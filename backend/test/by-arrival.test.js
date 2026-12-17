import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-arrival$2')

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
  return { status: response.status, json: await response.json() }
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

test('a clinician who sees patients by arrival: bookings are for the day, many at once, filed at opening time', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner', email: 'owner@arrival.test', phone: '+201000000970', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Arrival Clinic', slug: 'arrival-clinic', type: 'general', phone: '+201000000971', email: 'clinic@arrival.test', address: 'Street 9', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal', department: 'general' } })).json.data.id
  const service = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Visit', price: 300 } })).json.data
  const hours = Array.from({ length: 7 }, (_, day) => ({ day, enabled: day !== 5, start: '10:00', end: '00:00' }))
  const doctor = await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Queue', specialtyId, email: 'queue@arrival.test', phone: '+201000000972', serviceIds: [service.id], workingHours: hours, byArrival: true } })
  assert.equal(doctor.status, 201)
  assert.equal(doctor.json.data.byArrival, true)
  const doctorId = doctor.json.data.id
  const patient = async (phone) => (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Patient', lastName: 'Arrival', phone, dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id

  // 2027-01-04 is a Monday.
  const slots = (await request(`/appointments/availability?doctorId=${doctorId}&date=2027-01-04&serviceId=${service.id}`, owner)).json.data
  assert.equal(slots.length, 1)
  assert.equal(slots[0].byArrival, true)
  assert.equal(slots[0].time, '10:00')

  const book = async (patientId, startTime) => request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: service.id, date: '2027-01-04', startTime, status: 'confirmed' } })
  const first = await book(await patient('+201000000973'), '10:00')
  const second = await book(await patient('+201000000974'), '15:30')
  assert.equal(first.status, 201)
  assert.equal(second.status, 201)
  assert.equal(second.json.data.byArrival, true)
  assert.equal(second.json.data.startTime, '10:00')

  // The day off stays closed.
  assert.equal((await book(await patient('+201000000975'), '10:00')).status, 201)
  const friday = await request('/appointments', { method: 'POST', ...owner, body: { patientId: await patient('+201000000976'), doctorId, specialtyId, serviceId: service.id, date: '2027-01-08', startTime: '10:00' } })
  assert.equal(friday.status, 400)

  // Switched back to hours: bookings need free slots again.
  assert.equal((await request(`/doctors/${doctorId}`, { method: 'PATCH', ...owner, body: { byArrival: false } })).status, 200)
  assert.equal((await book(await patient('+201000000977'), '10:00')).status, 409)
})
