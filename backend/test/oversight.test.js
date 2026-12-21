import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-oversight$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { Appointment } = await import('../src/modules/appointments/appointment.model.js')

let server
let baseUrl

async function request(path, { method = 'GET', token, clinicId, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (clinicId) headers['X-Clinic-Id'] = clinicId
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  return { status: response.status, json: await response.json() }
}

test.before(async () => {
  await connectDatabase(env.mongodbUri)
  await freshDatabase()
  server = createApp().listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`
})

test.after(async () => {
  await mongoose.connection.dropDatabase()
  await new Promise((resolve) => server.close(resolve))
  await mongoose.disconnect()
})

test('the owner and an admin edit and delete anything: signed notes, other doctors\' prescriptions, a clinician with visits', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner', email: 'owner@oversight.test', phone: '+201000000960', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Oversight Clinic', slug: 'oversight-clinic', type: 'general', phone: '+201000000961', email: 'clinic@oversight.test', address: 'Street 9', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal', department: 'general' } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Ali', lastName: 'Test', phone: '+201000000962', dateOfBirth: '1980-01-01', gender: 'male' } })).json.data.id

  const member = async (role, email, phone) => {
    assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: `Over ${role}`, email, phone, role, status: 'active', password: 'password123' } })).status, 201)
    return { token: (await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  }
  const admin = await member('admin', 'admin@oversight.test', '+201000000963')
  const doctor = await member('doctor', 'doctor@oversight.test', '+201000000964')
  const doctorProfile = { firstName: 'Over', lastName: 'Doctor', specialtyId, email: 'doctor@oversight.test', phone: '+201000000964', serviceIds: [] }
  assert.equal((await request('/doctors', { method: 'POST', ...owner, body: doctorProfile })).status, 201)
  const doctorId = (await request('/doctors/me', doctor)).json.data.id
  assert.equal((await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { primaryDoctorId: doctorId } })).status, 200)

  // The doctor writes and signs a note, with a prescription on it.
  const note = (await request('/medical-records', { method: 'POST', ...doctor, body: { patientId, date: '2026-12-01', reason: 'Cough', diagnosis: 'Common cold', notes: 'Chest clear.' } })).json.data
  assert.equal((await request(`/medical-records/${note.id}/sign`, { method: 'POST', ...doctor })).status, 200)
  const rx = { patientId, recordId: note.id, date: '2026-12-01', items: [{ drugName: 'Paracetamol', strength: '500 mg', form: 'أقراص', dose: 'قرص', frequency: 'مرتين', duration: '5 أيام' }] }
  const onNote = (await request('/prescriptions', { method: 'POST', ...doctor, body: rx })).json.data
  const another = (await request('/prescriptions', { method: 'POST', ...doctor, body: { ...rx, recordId: undefined } })).json.data

  // The admin edits the signed note, then deletes it; its prescription stays, unlinked.
  const seen = (await request(`/medical-records/${note.id}`, admin)).json.data
  assert.equal(seen.permissions.canEdit, true)
  assert.equal(seen.permissions.canDelete, true)
  const edited = await request(`/medical-records/${note.id}`, { method: 'PATCH', ...admin, body: { notes: 'Corrected by admin.' } })
  assert.equal(edited.status, 200)
  assert.equal(edited.json.data.notes, 'Corrected by admin.')
  assert.equal((await request(`/medical-records/${note.id}`, { method: 'DELETE', ...admin })).status, 200)
  const kept = await request(`/prescriptions/${onNote.id}`, owner)
  assert.equal(kept.status, 200)
  assert.equal(kept.json.data.recordId ?? null, null)

  // The owner cancels one of the doctor's prescriptions and the admin deletes the other.
  assert.equal((await request(`/prescriptions/${onNote.id}/cancel`, { method: 'POST', ...owner, body: { reason: 'Wrong patient' } })).status, 200)
  assert.equal((await request(`/prescriptions/${another.id}`, { method: 'DELETE', ...admin })).status, 200)

  // The admin sets a special discount, like the owner.
  assert.equal((await request(`/patients/${patientId}/special-discount`, { method: 'PUT', ...admin, body: { kind: 'colleague', type: 'percent', value: 10, note: 'Colleague' } })).status, 200)

  // A clinician with visits: the admin removes them; history stays, coming bookings are cancelled.
  const visit = (when, reference) => ({
    clinicId: owner.clinicId, patientId, doctorId, specialtyId, serviceId: new mongoose.Types.ObjectId(), department: 'general',
    date: when.toISOString().slice(0, 10), startTime: '10:00', endTime: '10:30', startAt: when, endAt: new Date(when.getTime() + 30 * 60000),
    status: 'confirmed', source: 'reception', bookingReference: reference,
  })
  await Appointment.create(visit(new Date('2026-01-05T08:00:00.000Z'), 'OVER-0001'))
  const coming = await Appointment.create(visit(new Date(Date.now() + 7 * 86400000), 'OVER-0002'))
  const removed = await request(`/doctors/${doctorId}`, { method: 'DELETE', ...admin })
  assert.equal(removed.status, 200)
  assert.equal(removed.json.data.archived, true)
  assert.equal((await Appointment.findById(coming._id)).status, 'cancelled')
  assert.equal(await Appointment.countDocuments({ clinicId: owner.clinicId, doctorId }), 2)
  const listed = (await request('/doctors?limit=100', owner)).json.data.find((item) => item.id === doctorId)
  assert.equal(listed.deleted, true)
  assert.equal((await request('/doctors/me', doctor)).json.data, null)
  assert.equal((await request(`/doctors/${doctorId}`, { method: 'DELETE', ...admin })).status, 404)

  // Adding them again brings the same profile back.
  const back = await request('/doctors', { method: 'POST', ...owner, body: doctorProfile })
  assert.equal(back.status, 201)
  assert.equal(back.json.data.id, doctorId)
  assert.equal(back.json.data.deleted, false)
})
