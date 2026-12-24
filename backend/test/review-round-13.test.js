import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round13$2')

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

test('a pound package beside dollar pulses on the sheet, the day board after midnight, no-show deposits', async () => {
  const today = clinicToday('Africa/Cairo')
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Thirteen Owner', email: 'owner@round13.test', phone: '+201000001300', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Thirteen', slug: 'round-thirteen', type: 'general', phone: '+201000001301', email: 'clinic@round13.test', address: 'Street 130', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const service = async (body) => (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, ...body } })).json.data.id
  const visitId = await service({ name: 'Visit', price: 400 })
  const checkId = await service({ name: 'Check', price: 300 })
  const laserId = await service({ name: 'Laser', price: 0, pricePerPulse: 2, currency: 'USD', doctorShare: { percent: 40, deduct: 0, deductType: 'fixed' } })
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '00:00', end: '23:59' }))
  const ownerDoc = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Thirteen', lastName: 'Owner', specialtyId, email: 'owner@round13.test', phone: '+201000001302', serviceIds: [visitId, laserId], workingHours: hours } })).json.data.id
  const otherDoc = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Other', lastName: 'Doc', specialtyId, email: 'other@round13.test', phone: '+201000001303', serviceIds: [checkId], workingHours: hours } })).json.data.id
  assert.equal((await request(`/finance/shares/${otherDoc}`, { method: 'PUT', ...owner, body: { type: 'percent', value: 10 } })).status, 200)
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'One', lastName: 'Thirteen', phone: '+201000001310', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const appointments = mongoose.connection.collection('appointments')
  const oid = (id) => new mongoose.Types.ObjectId(id)

  // 1200 pulses: 1000 from a pound package (1500 EGP), 200 billed at $2. Dollar sessions are the
  // owner's; this one is moved to another clinician afterwards, as older records may be.
  const packId = (await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: '1000 pulses', unit: 'pulses', pulseCount: 1000, price: 1500, validityDays: 365 } })).json.data.id
  const enrollment = (await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId: packId, patientId, purchasedOn: today } })).json.data
  assert.equal((await request('/payments', { method: 'POST', ...owner, body: { invoiceId: enrollment.invoiceId, amount: 1500, method: 'cash', paidOn: today } })).status, 201)
  const laser = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId: ownerDoc, specialtyId, serviceId: laserId, date: today, startTime: '00:00', status: 'arrived' } })).json.data
  assert.equal((await request(`/appointments/${laser.id}/pulses`, { method: 'PATCH', ...owner, body: { pulses: 1200 } })).status, 200)
  assert.equal((await request(`/appointments/${laser.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
  assert.equal((await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: laser.id } })).status, 201)
  await appointments.updateOne({ _id: oid(laser.id) }, { $set: { doctorId: oid(otherDoc) } })

  // The pound part is paid by the service's own share (40% of 1500); the dollar part by the clinician's 10%.
  const row = (await request(`/finance/earnings?from=${today}&to=${today}`, { ...owner })).json.data.clinicians.find((item) => item.doctorId === otherDoc)
  assert.deepEqual([row.revenue, row.earned, row.usd.revenue, row.usd.earned], [1500, 600, 400, 40])
  // The sheet gives each currency its own line, with its own pulses and price per pulse.
  const sheet = (await request(`/finance/earnings/sessions?from=${today}&to=${today}&doctorId=${otherDoc}`, { ...owner })).json.data
  const lines = sheet.filter((item) => item.appointmentId === laser.id).map((item) => [item.currency, item.value, item.pulses, item.earned, item.pricePerPulse])
  assert.deepEqual(lines, [['EGP', 1500, 1000, 600, 1.5], ['USD', 400, 200, 40, 2]])

  // A visit of the day before at 25:00 (01:00 today), still open, is on today's board.
  const yesterday = addDays(today, -1)
  const late = await appointments.insertOne({
    clinicId: oid(owner.clinicId), patientId: oid(patientId), doctorId: oid(otherDoc), specialtyId: oid(specialtyId), serviceId: oid(checkId), department: 'general',
    date: yesterday, startTime: '25:00', endTime: '25:30', startAt: new Date(`${today}T01:00:00.000Z`), endAt: new Date(`${today}T01:30:00.000Z`), status: 'confirmed', bookingReference: 'CF-R13LATE', createdAt: new Date(), updatedAt: new Date(),
  })
  const board = (await request(`/appointments/day?date=${today}`, { ...owner }))
  assert.equal(board.status, 200, JSON.stringify(board.json))
  assert.ok(board.json.data.some((item) => item.id === late.insertedId.toString()))

  // A no-show that kept its pound deposit doesn't stop the service from being priced in dollars.
  const kept = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId: ownerDoc, specialtyId, serviceId: visitId, date: today, startTime: '02:00', status: 'confirmed', deposit: { amount: 100, method: 'cash' } } })).json.data
  assert.equal((await request(`/appointments/${kept.id}/status`, { method: 'PATCH', ...owner, body: { status: 'no-show' } })).status, 200)
  const turned = await request(`/services/${visitId}`, { method: 'PATCH', ...owner, body: { currency: 'USD' } })
  assert.equal(turned.status, 200, JSON.stringify(turned.json))
})
