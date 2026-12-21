import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round10$2')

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

test('no-shows by the update route, dollar services in the report, audit names after a deletion', async () => {
  const today = clinicToday('Africa/Cairo')
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Ten Owner', email: 'owner@round10.test', phone: '+201000001000', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Ten', slug: 'round-ten', type: 'general', phone: '+201000001001', email: 'clinic@round10.test', address: 'Street 100', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const visitId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Visit', durationMinutes: 30, price: 400 } })).json.data.id
  const usdId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Abroad', durationMinutes: 30, price: 100, currency: 'USD' } })).json.data.id
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '00:00', end: '23:59' }))
  // The owner is the clinician, so dollar sessions can be booked with them.
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Ten', lastName: 'Owner', specialtyId, email: 'owner@round10.test', phone: '+201000001002', serviceIds: [visitId, usdId], workingHours: hours } })).json.data.id
  const patient = async (firstName, phone) => (await request('/patients', { method: 'POST', ...owner, body: { firstName, lastName: 'Ten', phone, dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const book = async (patientId, serviceId, date, startTime) => {
    const booked = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date, startTime, status: 'confirmed' } })
    assert.equal(booked.status, 201, JSON.stringify(booked.json))
    return booked.json.data.id
  }

  // A future visit can't be marked a no-show through the update route either.
  const p1 = await patient('One', '+201000001010')
  const ahead = await book(p1, visitId, '2098-02-03', '10:00')
  assert.equal((await request(`/appointments/${ahead}`, { method: 'PATCH', ...owner, body: { status: 'no-show' } })).status, 409)
  // A past no-show can't be moved into the future as one.
  const past = await book(p1, visitId, today, '00:00')
  assert.equal((await request(`/appointments/${past}/status`, { method: 'PATCH', ...owner, body: { status: 'no-show' } })).status, 200)
  assert.equal((await request(`/appointments/${past}`, { method: 'PATCH', ...owner, body: { date: '2098-02-04', startTime: '10:00' } })).status, 409)
  assert.equal((await request(`/appointments/${past}`, { method: 'PATCH', ...owner, body: { notes: 'Called twice' } })).status, 200)

  // A dollar service's revenue in the report is in dollars.
  await book(p1, usdId, today, '01:00')
  const report = await request('/reports/summary', { ...owner })
  assert.equal(report.status, 200, JSON.stringify(report.json))
  const abroad = report.json.data.topServices.find((item) => item.id === usdId)
  assert.equal(abroad.currency, 'USD')
  assert.equal(report.json.data.topServices.find((item) => item.id === visitId).currency, 'EGP')

  // Entries written before names were kept still name the patient once the file is deleted.
  const p2 = await patient('Two', '+201000001011')
  const logs = mongoose.connection.collection('auditlogs')
  await logs.insertOne({ clinicId: new mongoose.Types.ObjectId(owner.clinicId), userId: new mongoose.Types.ObjectId(), userName: 'Old', role: 'owner', action: 'patient.view', patientId: new mongoose.Types.ObjectId(p2), patientName: '', createdAt: new Date() })
  assert.equal((await request(`/patients/${p2}`, { method: 'DELETE', ...owner })).status, 200)
  const entries = (await request(`/audit-logs?patientId=${p2}`, { ...owner })).json.data
  assert.ok(entries.length >= 2)
  assert.ok(entries.every((item) => item.patientName === 'Two Ten'), JSON.stringify(entries))
})
