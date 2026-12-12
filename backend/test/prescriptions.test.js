import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-rx$2')

const { default: mongoose } = await import('mongoose')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')

let server
let baseUrl

async function request(path, { method = 'GET', token, clinicId, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (clinicId) headers['X-Clinic-Id'] = clinicId
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  return { status: response.status, json: await response.json().catch(() => null) }
}

test.before(async () => {
  await connectDatabase(env.mongodbUri)
  await mongoose.connection.dropDatabase()
  server = createApp().listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`
})

test.after(async () => {
  await mongoose.connection.dropDatabase()
  await new Promise((resolve) => server.close(resolve))
  await mongoose.disconnect()
})

test('in a general clinic, doctors (and an owner who sees patients) write prescriptions; nobody else does', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner Doctor', email: 'owner@rx.test', phone: '+201000000700', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'عيادة الروشتة', slug: 'rx-clinic', type: 'general', phone: '+201000000701', email: 'clinic@rx.test', address: 'Street 70', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'الباطنة', department: 'general' } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'محمد', lastName: 'علي', phone: '+201000000702', dateOfBirth: '1980-01-01', gender: 'male' } })).json.data.id
  const rx = { patientId, date: '2026-12-07', items: [{ drugName: 'Amlodipine', strength: '5 mg', form: 'أقراص', dose: 'قرص', frequency: 'مرة يوميًا', duration: 'شهر' }], diagnosis: 'Essential hypertension', notes: 'قياس الضغط يوميًا' }

  // The owner has no clinician profile yet: no prescribing.
  assert.equal((await request('/prescriptions', { method: 'POST', ...owner, body: rx })).status, 403)
  await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Owner', lastName: 'Doctor', specialtyId, email: 'owner@rx.test', phone: '+201000000703', serviceIds: [] } })
  const byOwner = await request('/prescriptions', { method: 'POST', ...owner, body: rx })
  assert.equal(byOwner.status, 201)
  assert.match(byOwner.json.data.reference, /^RX-/)
  assert.equal(byOwner.json.data.diagnosis, 'Essential hypertension')

  const member = async (role, email, phone, withProfile) => {
    assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: `Rx ${role}`, email, phone, role, status: 'active', password: 'password123' } })).status, 201)
    if (withProfile) await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Rx', lastName: role, specialtyId, email, phone, serviceIds: [] } })
    return { token: (await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  }
  const doctor = await member('doctor', 'doctor@rx.test', '+201000000704', true)
  const desk = await member('receptionist', 'desk@rx.test', '+201000000705', false)
  // A doctor prescribes only for patients on their care team: here, as the primary doctor.
  const doctorProfileId = (await request('/doctors/me', doctor)).json.data.id
  assert.equal((await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { primaryDoctorId: doctorProfileId } })).status, 200)

  const byDoctor = await request('/prescriptions', { method: 'POST', ...doctor, body: rx })
  assert.equal(byDoctor.status, 201)
  assert.equal((await request('/prescriptions', { method: 'POST', ...desk, body: rx })).status, 403)
  assert.equal((await request('/prescriptions', desk)).status, 403)

  // Only the prescriber can cancel their own prescription.
  assert.equal((await request(`/prescriptions/${byDoctor.json.data.id}/cancel`, { method: 'POST', ...owner, body: { reason: 'x' } })).status, 403)
  const cancelled = await request(`/prescriptions/${byDoctor.json.data.id}/cancel`, { method: 'POST', ...doctor, body: { reason: 'تغيير الجرعة' } })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.json.data.status, 'cancelled')

  const list = await request(`/prescriptions?patientId=${patientId}`, owner)
  assert.equal(list.json.data.length, 2)
})

test('in a mental-health clinic, an owner who is a psychiatrist there prescribes; one in therapy does not', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner Psychiatrist', email: 'owner@mh-rx.test', phone: '+201000000720', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مركز نفسي', slug: 'mh-rx-clinic', type: 'mental-health', phone: '+201000000721', email: 'clinic@mh-rx.test', address: 'Street 72', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'سارة', lastName: 'علي', phone: '+201000000722', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const rx = { patientId, date: '2026-12-08', items: [{ drugName: 'Sertraline', strength: '50 mg', dose: 'قرص', frequency: 'مرة يوميًا', duration: 'شهر' }] }

  // No clinician profile: no prescribing.
  assert.equal((await request('/prescriptions', { method: 'POST', ...owner, body: rx })).status, 403)
  // A profile in therapy: still none.
  const therapy = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'العلاج النفسي', department: 'therapy' } })).json.data.id
  const profile = await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Owner', lastName: 'Psychiatrist', specialtyId: therapy, email: 'owner@mh-rx.test', phone: '+201000000723', serviceIds: [] } })
  assert.equal(profile.status, 201)
  assert.equal((await request('/prescriptions', { method: 'POST', ...owner, body: rx })).status, 403)
  // Moved to psychiatry: the owner prescribes.
  const psychiatry = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'الطب النفسي', department: 'psychiatry' } })).json.data.id
  assert.equal((await request(`/doctors/${profile.json.data.id}`, { method: 'PATCH', ...owner, body: { specialtyIds: [psychiatry] } })).status, 200)
  const byOwner = await request('/prescriptions', { method: 'POST', ...owner, body: rx })
  assert.equal(byOwner.status, 201)
  assert.match(byOwner.json.data.reference, /^RX-/)
})
