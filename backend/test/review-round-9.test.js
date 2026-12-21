import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round9$2')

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

test('archived patients\' visits, packages sold by mistake, refunds without their invoice', async () => {
  const today = clinicToday('Africa/Cairo')
  const soon = addDays(today, 3)
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Nine Owner', email: 'owner@round9.test', phone: '+201000000900', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Nine', slug: 'round-nine', type: 'general', phone: '+201000000901', email: 'clinic@round9.test', address: 'Street 90', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const visitId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Visit', durationMinutes: 30, price: 400 } })).json.data.id
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '09:00', end: '17:00' }))
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Nine', lastName: 'Doc', specialtyId, email: 'doc@round9.test', phone: '+201000000902', serviceIds: [visitId], workingHours: hours } })).json.data.id
  const patient = async (firstName, phone) => (await request('/patients', { method: 'POST', ...owner, body: { firstName, lastName: 'Nine', phone, dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const patients = mongoose.connection.collection('patients')
  const oid = (id) => new mongoose.Types.ObjectId(id)

  // An archived patient's visit stays editable; they can't be booked again.
  const gone = await patient('Gone', '+201000000910')
  const visit = (await request('/appointments', { method: 'POST', ...owner, body: { patientId: gone, doctorId, specialtyId, serviceId: visitId, date: soon, startTime: '10:00', status: 'confirmed' } })).json.data
  await patients.updateOne({ _id: oid(gone) }, { $set: { deletedAt: new Date() } })
  const edited = await request(`/appointments/${visit.id}`, { method: 'PATCH', ...owner, body: { notes: 'Fixed note' } })
  assert.equal(edited.status, 200, JSON.stringify(edited.json))
  const other = await patient('Other', '+201000000911')
  const moved = await request(`/appointments/${visit.id}`, { method: 'PATCH', ...owner, body: { patientId: other } })
  assert.equal(moved.status, 200, JSON.stringify(moved.json))
  assert.equal((await request(`/appointments/${visit.id}`, { method: 'PATCH', ...owner, body: { patientId: gone } })).status, 400)
  assert.equal((await request('/appointments', { method: 'POST', ...owner, body: { patientId: gone, doctorId, specialtyId, serviceId: visitId, date: soon, startTime: '11:00', status: 'confirmed' } })).status, 400)

  // A package sold by mistake can be removed with its unpaid invoice; a paid one needs a refund first.
  const buyer = await patient('Buyer', '+201000000912')
  const packageId = (await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: 'Five', sessionCount: 5, price: 1000, validityDays: 90, serviceIds: [visitId] } })).json.data.id
  const sell = async () => (await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId, patientId: buyer, purchasedOn: today } })).json.data
  const mistake = await sell()
  assert.ok(mistake.invoiceId)
  assert.equal((await request(`/packages/enrollments/${mistake.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal(await mongoose.connection.collection('invoices').countDocuments({ _id: oid(mistake.invoiceId) }), 0)
  const paidFor = await sell()
  const payment = (await request('/payments', { method: 'POST', ...owner, body: { invoiceId: paidFor.invoiceId, amount: 1000, method: 'cash', paidOn: today } })).json.data
  const refused = await request(`/packages/enrollments/${paidFor.id}`, { method: 'DELETE', ...owner })
  assert.equal(refused.status, 409)
  assert.match(refused.json.message, /refund/i)

  // A payment whose invoice is gone: a clear refusal, not a crash.
  await mongoose.connection.collection('invoices').deleteOne({ _id: oid(paidFor.invoiceId) })
  const orphan = await request(`/payments/${payment.id}/refund`, { method: 'POST', ...owner, body: { amount: 100, paidOn: today, reason: 'Try' } })
  assert.equal(orphan.status, 409)
})
