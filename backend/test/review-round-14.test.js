import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round14$2')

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

test('fixed shares settled once on mixed sessions, no-shows with a deposit brought back, carried visits on the board', async () => {
  const today = clinicToday('Africa/Cairo')
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Fourteen Owner', email: 'owner@round14.test', phone: '+201000001400', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Fourteen', slug: 'round-fourteen', type: 'general', phone: '+201000001401', email: 'clinic@round14.test', address: 'Street 140', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const service = async (body) => (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, ...body } })).json.data.id
  const visitId = await service({ name: 'Visit', price: 400 })
  const checkId = await service({ name: 'Check', price: 300 })
  const laserId = await service({ name: 'Laser', price: 0, pricePerPulse: 2, currency: 'USD' })
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '00:00', end: '23:59' }))
  const ownerDoc = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Fourteen', lastName: 'Owner', specialtyId, email: 'owner@round14.test', phone: '+201000001402', serviceIds: [visitId, laserId], workingHours: hours } })).json.data.id
  const otherDoc = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Other', lastName: 'Doc', specialtyId, email: 'other@round14.test', phone: '+201000001403', serviceIds: [checkId], workingHours: hours } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'One', lastName: 'Fourteen', phone: '+201000001410', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const appointments = mongoose.connection.collection('appointments')
  const oid = (id) => new mongoose.Types.ObjectId(id)

  // An online laser session: 1000 pulses from a pound package (1500 EGP), 200 billed at $2 ($400).
  const packId = (await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: '1000 pulses', unit: 'pulses', pulseCount: 1000, price: 1500, validityDays: 365 } })).json.data.id
  const enrollment = (await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId: packId, patientId, purchasedOn: today } })).json.data
  assert.equal((await request('/payments', { method: 'POST', ...owner, body: { invoiceId: enrollment.invoiceId, amount: 1500, method: 'cash', paidOn: today } })).status, 201)
  const laser = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId: ownerDoc, specialtyId, serviceId: laserId, date: today, startTime: '00:00', status: 'arrived' } })).json.data
  assert.equal((await request(`/appointments/${laser.id}/pulses`, { method: 'PATCH', ...owner, body: { pulses: 1200 } })).status, 200)
  assert.equal((await request(`/appointments/${laser.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
  assert.equal((await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: laser.id } })).status, 201)
  // Moved to another clinician, as older records may be, and held online.
  await appointments.updateOne({ _id: oid(laser.id) }, { $set: { doctorId: oid(otherDoc), mode: 'online' } })
  const earned = async () => {
    const row = (await request(`/finance/earnings?from=${today}&to=${today}`, { ...owner })).json.data.clinicians.find((item) => item.doctorId === otherDoc)
    return [row.earned, row.usd.earned]
  }
  // Clinic-fixed with a dollar amount: the clinic's $10 comes off the dollar invoice once; the pound part is the clinician's.
  assert.equal((await request(`/finance/shares/${otherDoc}/online`, { method: 'PUT', ...owner, body: { type: 'clinic-fixed', value: 500, valueUsd: 10 } })).status, 200)
  assert.deepEqual(await earned(), [1500, 390])
  // Fixed with a dollar amount: paid once, in dollars.
  assert.equal((await request(`/finance/shares/${otherDoc}/online`, { method: 'PUT', ...owner, body: { type: 'fixed', value: 300, valueUsd: 10 } })).status, 200)
  assert.deepEqual(await earned(), [0, 10])
  // Fixed without a dollar amount: paid once, in pounds.
  assert.equal((await request(`/finance/shares/${otherDoc}/online`, { method: 'PUT', ...owner, body: { type: 'fixed', value: 300, valueUsd: 0 } })).status, 200)
  assert.deepEqual(await earned(), [300, 0])

  // A no-show that kept a pound deposit can't come back once its service is priced in dollars.
  const kept = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId: ownerDoc, specialtyId, serviceId: visitId, date: today, startTime: '02:00', status: 'confirmed', deposit: { amount: 100, method: 'cash' } } })).json.data
  assert.equal((await request(`/appointments/${kept.id}/status`, { method: 'PATCH', ...owner, body: { status: 'no-show' } })).status, 200)
  assert.equal((await request(`/services/${visitId}`, { method: 'PATCH', ...owner, body: { currency: 'USD' } })).status, 200)
  assert.equal((await request(`/appointments/${kept.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 409)
  assert.equal((await request(`/appointments/${kept.id}`, { method: 'PATCH', ...owner, body: { status: 'arrived' } })).status, 409)

  // The day before's visits past midnight stay on today's board once closed, and open ones have a queue place.
  const yesterday = addDays(today, -1)
  const carried = (startTime, hour, status) => ({
    clinicId: oid(owner.clinicId), patientId: oid(patientId), doctorId: oid(otherDoc), specialtyId: oid(specialtyId), serviceId: oid(checkId), department: 'general',
    date: yesterday, startTime, endTime: `${hour}:30`, startAt: new Date(`${today}T0${hour - 24}:00:00.000Z`), endAt: new Date(`${today}T0${hour - 24}:30:00.000Z`),
    status, bookingReference: `CF-R14-${hour}`, createdAt: new Date(), updatedAt: new Date(),
  })
  const done = await appointments.insertOne(carried('25:00', 25, 'completed'))
  const open = await appointments.insertOne(carried('26:00', 26, 'arrived'))
  const board = (await request(`/appointments/day?date=${today}`, { ...owner })).json.data
  assert.ok(board.some((item) => item.id === done.insertedId.toString()))
  assert.ok(board.find((item) => item.id === open.insertedId.toString())?.queue)
})
