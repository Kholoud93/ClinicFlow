import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-appointment-import$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { addDays, clinicToday } = await import('../src/utils/clinic-time.js')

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

test('appointment import: upcoming bookings from another system, once only, clear of busy times', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Import Owner', email: 'owner@appts.test', phone: '+201000000840', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Appointments Clinic', slug: 'appts-clinic', type: 'mental-health', phone: '+201000000841', email: 'clinic@appts.test', address: 'Street 84', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Psychiatry', department: 'psychiatry' } })).json.data.id
  const first = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Consultation', price: 500, visitType: 'first' } })).json.data
  const followUp = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 20, name: 'Follow-up', price: 400, visitType: 'follow-up' } })).json.data
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    // Evening hours every day: the file's bookings are in the evening, and a booking outside
    // the clinician's hours is left out as it would be refused here.
    body: { firstName: 'Mohamed', lastName: 'Hamza', specialtyId, email: 'hamza@appts.test', phone: '+201000000842', serviceIds: [first.id, followUp.id], workingHours: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '09:00', end: '23:00' })) },
  })).json.data.id
  await request('/patients/import', { method: 'POST', ...owner, body: { rows: [{ line: 2, firstName: 'منى', lastName: 'عادل', phone: '01000000843' }, { line: 3, firstName: 'سامي', lastName: 'نور', phone: '01000000844' }] } })

  const today = clinicToday('Africa/Cairo')
  const soon = addDays(today, 3)
  const rows = [
    { line: 2, sourceId: 'dentolize:a1', phone: '+201000000843', patientName: 'منى عادل', doctor: 'Dr Mohamed Hamza', date: soon, startTime: '18:00', minutes: 30, status: 'confirmed' },
    // The same clinician at the same time for someone else: left out.
    { line: 3, sourceId: 'dentolize:a2', phone: '+201000000844', patientName: 'سامي نور', doctor: 'Dr Mohamed Hamza', date: soon, startTime: '18:15', minutes: 30 },
    { line: 4, sourceId: 'dentolize:a3', phone: '+201000000844', patientName: 'سامي نور', doctor: 'Dr Mohamed Hamza', date: addDays(today, -2), startTime: '18:00', minutes: 30 },
    { line: 5, sourceId: 'dentolize:a4', phone: '+201000000899', patientName: 'غير موجود', doctor: 'Dr Mohamed Hamza', date: soon, startTime: '20:00', minutes: 30 },
    { line: 6, sourceId: 'dentolize:a5', phone: '+201000000844', patientName: 'سامي نور', doctor: 'Psy Nobody', date: soon, startTime: '20:00', minutes: 30 },
  ]

  const check = await request('/appointments/import', { method: 'POST', ...owner, body: { rows, dryRun: true } })
  assert.equal(check.status, 200)
  assert.deepEqual(check.json.data.rows.map((row) => row.status), ['ready', 'conflict', 'past', 'no-patient', 'no-doctor'])
  // Booked for the clinician's usual follow-up unless another service is chosen.
  const hamza = check.json.data.doctors.find((item) => item.name === 'Dr Mohamed Hamza')
  assert.equal(hamza.doctorId, doctorId)
  assert.equal(hamza.serviceId, followUp.id)

  const run = await request('/appointments/import', { method: 'POST', ...owner, body: { rows, doctors: [{ name: 'Dr Mohamed Hamza', doctorId, serviceId: first.id }] } })
  assert.equal(run.status, 201)
  assert.equal(run.json.data.created, 1)
  const again = await request('/appointments/import', { method: 'POST', ...owner, body: { rows } })
  assert.equal(again.json.data.created, 0)
  assert.equal(again.json.data.duplicates, 1)

  const booked = (await request(`/appointments?date=${soon}`, owner)).json.data
  assert.equal(booked.length, 1)
  assert.equal(booked[0].serviceId, first.id)
  assert.equal(booked[0].status, 'confirmed')
  assert.equal(booked[0].startTime, '18:00')
  assert.equal(booked[0].endTime, '18:30')

  // Only the owner or an admin books for everyone at once.
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Desk', email: 'desk@appts.test', phone: '+201000000845', role: 'receptionist', status: 'active', password: 'password123' } })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@appts.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  assert.equal((await request('/appointments/import', { method: 'POST', ...desk, body: { rows, dryRun: true } })).status, 403)
})
