import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-visits$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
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

test('visit types: a new patient comes for a first visit, then the service kind or a follow-up, and staff can pick', async () => {
  const register = await request('/auth/register', { method: 'POST', body: { fullName: 'Dr Owner', email: 'owner@visits.test', phone: '+201000000970', password: 'password123' } })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Visits Clinic', slug: 'visits-clinic', type: 'general', phone: '+201000000971', email: 'clinic@visits.test', address: 'Street 1', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const checkup = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Checkup', price: 300 } })).json.data
  const therapy = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Therapy', price: 500, visitType: 'session' } })).json.data
  assert.equal(therapy.visitType, 'session')
  assert.equal(checkup.visitType, '')
  const allWeek = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' }))
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Omar', lastName: 'Test', specialtyId, email: 'omar@visits.test', phone: '+201000000972', serviceIds: [checkup.id, therapy.id], workingHours: allWeek },
  })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'New', lastName: 'Test', phone: '+201000000973', dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id

  const book = async (service, startTime, extra = {}) => request('/appointments', {
    method: 'POST',
    ...owner,
    body: { patientId, doctorId, specialtyId, serviceId: service.id, date: '2027-09-06', startTime, status: 'confirmed', ...extra },
  })

  // Never seen: a first visit, even for a session service.
  const first = await book(therapy, '09:00')
  assert.equal(first.status, 201)
  assert.equal(first.json.data.visitType, 'first')
  // Seen before: the service's kind, or a follow-up.
  assert.equal((await book(therapy, '10:00')).json.data.visitType, 'session')
  assert.equal((await book(checkup, '11:00')).json.data.visitType, 'follow-up')
  // Staff can pick it, and change it later.
  const picked = await book(checkup, '12:00', { visitType: 'session' })
  assert.equal(picked.json.data.visitType, 'session')
  const changed = await request(`/appointments/${picked.json.data.id}`, { method: 'PATCH', ...owner, body: { visitType: 'follow-up' } })
  assert.equal(changed.status, 200)
  assert.equal(changed.json.data.visitType, 'follow-up')
  assert.equal((await book(checkup, '13:00', { visitType: 'bogus' })).status, 400)

  // A cancelled first booking doesn't count as having been seen.
  const other = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Other', lastName: 'Test', phone: '+201000000974', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const cancelled = await request('/appointments', { method: 'POST', ...owner, body: { patientId: other, doctorId, specialtyId, serviceId: checkup.id, date: '2027-09-07', startTime: '09:00', status: 'confirmed' } })
  assert.equal(cancelled.json.data.visitType, 'first')
  assert.equal((await request(`/appointments/${cancelled.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'cancelled' } })).status, 200)
  const again = await request('/appointments', { method: 'POST', ...owner, body: { patientId: other, doctorId, specialtyId, serviceId: checkup.id, date: '2027-09-07', startTime: '10:00', status: 'confirmed' } })
  assert.equal(again.json.data.visitType, 'first')

  // The day board carries it for the cards.
  const day = await request('/appointments/day?date=2027-09-06', owner)
  assert.equal(day.status, 200)
  assert.deepEqual(day.json.data.map((item) => item.visitType).sort(), ['first', 'follow-up', 'follow-up', 'session'])
})
