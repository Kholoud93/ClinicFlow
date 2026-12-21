import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round7$2')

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

test('the appointment import: hours, times already gone, visits past midnight, a busy clinician', async () => {
  const today = clinicToday('Africa/Cairo')
  const soon = addDays(today, 3)
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Seven Owner', email: 'owner@round7.test', phone: '+201000000700', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Seven', slug: 'round-seven', type: 'general', phone: '+201000000701', email: 'clinic@round7.test', address: 'Street 70', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const visitId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Visit', durationMinutes: 30, price: 400 } })).json.data.id
  const doctor = async (firstName, email, phone, start, end) => (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName, lastName: 'Seven', specialtyId, email, phone, serviceIds: [visitId], workingHours: Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start, end })) },
  })).json.data.id
  const dayDoc = await doctor('Day', 'day@round7.test', '+201000000702', '09:00', '17:00')
  const allDay = await doctor('All', 'all@round7.test', '+201000000703', '00:00', '23:59')
  const patient = async (firstName, phone) => (await request('/patients', { method: 'POST', ...owner, body: { firstName, lastName: 'Seven', phone, dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const [p1, p2, p3, p4] = [await patient('One', '+201000000711'), await patient('Two', '+201000000712'), await patient('Three', '+201000000713'), await patient('Four', '+201000000714')]
  const appointments = mongoose.connection.collection('appointments')
  const row = (line, phone, doctorName, date, startTime) => ({ line, sourceId: `r7:${line}`, phone, patientName: '', doctor: doctorName, date, startTime, minutes: 30 })
  const doctors = [{ name: 'Day Seven', doctorId: dayDoc, serviceId: visitId }, { name: 'All Seven', doctorId: allDay, serviceId: visitId }]

  // A visit of the day before running past midnight into `soon`.
  const before = addDays(soon, -1)
  await appointments.insertOne({
    clinicId: new mongoose.Types.ObjectId(owner.clinicId), patientId: new mongoose.Types.ObjectId(p4), doctorId: new mongoose.Types.ObjectId(allDay),
    date: before, startTime: '23:30', endTime: '24:30', startAt: new Date(`${before}T23:30:00.000Z`), endAt: new Date(`${soon}T00:30:00.000Z`), status: 'confirmed', bookingReference: 'CF-R7MIDNIGHT',
  })

  const rows = [
    // Outside Dr Day's hours.
    row(2, '+201000000711', 'Day Seven', soon, '22:00'),
    // On top of the visit from the night before.
    row(3, '+201000000712', 'All Seven', soon, '00:00'),
    // Fine.
    row(4, '+201000000713', 'Day Seven', soon, '10:00'),
  ]
  const check = await request('/appointments/import', { method: 'POST', ...owner, body: { rows, doctors, dryRun: true } })
  assert.equal(check.status, 200, JSON.stringify(check.json))
  assert.deepEqual(check.json.data.rows.map((item) => item.status), ['closed', 'conflict', 'ready'])

  // Earlier today and already over (skipped in the first hour of the day).
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
  if (time > '01:00') {
    const earlier = await request('/appointments/import', { method: 'POST', ...owner, body: { rows: [row(5, '+201000000711', 'All Seven', today, '00:00')], doctors, dryRun: true } })
    assert.deepEqual(earlier.json.data.rows.map((item) => item.status), ['past'])
  }

  // A clinician whose booking lock is held: their rows are left out as busy, the others are saved.
  await mongoose.connection.collection('doctors').updateOne({ _id: new mongoose.Types.ObjectId(allDay) }, { $set: { bookingLockUntil: new Date(Date.now() + 60_000) } })
  const run = await request('/appointments/import', { method: 'POST', ...owner, body: { rows: [row(6, '+201000000713', 'Day Seven', soon, '11:00'), row(7, '+201000000711', 'All Seven', soon, '12:00')], doctors } })
  assert.equal(run.status, 201, JSON.stringify(run.json))
  assert.deepEqual(run.json.data.rows.map((item) => item.status), ['created', 'busy'])
  assert.equal(run.json.data.created, 1)
  await mongoose.connection.collection('doctors').updateOne({ _id: new mongoose.Types.ObjectId(allDay) }, { $set: { bookingLockUntil: null } })
  // Imported again once the clinician is free: the saved row is a duplicate, the busy one goes in.
  const again = await request('/appointments/import', { method: 'POST', ...owner, body: { rows: [row(6, '+201000000713', 'Day Seven', soon, '11:00'), row(7, '+201000000711', 'All Seven', soon, '12:00')], doctors } })
  assert.deepEqual(again.json.data.rows.map((item) => item.status), ['duplicate', 'created'])
})
