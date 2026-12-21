import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-billing-fixes$2')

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

async function setUp() {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Billing Owner', email: 'owner@billing-fixes.test', phone: '+201000000800', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مركز الفواتير', slug: 'billing-fixes', type: 'general', phone: '+201000000801', email: 'centre@billing-fixes.test', address: 'Street 80', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'القلب', department: 'general' } })).json.data.id
  const service = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'كشف قلب', durationMinutes: 30, price: 800 } })).json.data
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Sameh', lastName: 'Heart', specialtyId, email: 'sameh@billing-fixes.test', phone: '+201000000802', serviceIds: [service.id] } })).json.data.id
  const contractId = (await request('/contracts', { method: 'POST', ...owner, body: { name: 'نقابة المهندسين', kind: 'syndicate', coveragePercent: 50, validFrom: '2027-01-01', validTo: '2027-01-31' } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'آدم', lastName: 'شريف', phone: '+201000000803', dateOfBirth: '1980-01-01', gender: 'male', contractId } })).json.data.id
  return { owner, specialtyId, service, doctorId, contractId, patientId }
}

test('contract visits, series and invoices after the review fixes', async () => {
  const { owner, specialtyId, service, doctorId, contractId, patientId } = await setUp()
  const visit = { patientId, doctorId, specialtyId, serviceId: service.id, startTime: '10:00', status: 'confirmed', payer: 'contract' }

  // A weekly series that runs past the contract's end books nothing at all.
  const series = await request('/appointments/series', { method: 'POST', ...owner, body: { ...visit, date: '2027-01-11', repeat: { every: 'week', count: 4 } } })
  assert.equal(series.status, 400)
  const booked = (await request(`/appointments?patientId=${patientId}`, owner)).json.data
  assert.equal((booked.items ?? booked).length, 0, 'no session is left behind when one date is not covered')

  // A visit that took place under the contract can be billed after the contract is stopped.
  const done = await request('/appointments', { method: 'POST', ...owner, body: { ...visit, date: '2027-01-12' } })
  assert.equal(done.status, 201)
  await request(`/appointments/${done.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })
  assert.equal((await request(`/contracts/${contractId}`, { method: 'PATCH', ...owner, body: { active: false } })).status, 200)
  assert.equal((await request('/appointments', { method: 'POST', ...owner, body: { ...visit, date: '2027-01-19' } })).status, 400, 'a stopped contract takes no new bookings')
  const bill = await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: done.json.data.id } })
  assert.equal(bill.status, 201)
  assert.equal(bill.json.data.contractShare, 400)

  // A new invoice is never paid before a payment is recorded.
  const invoice = (number, status) =>
    request('/invoices', { method: 'POST', ...owner, body: { patientId, issuedOn: '2027-02-01', dueOn: '2027-02-01', ...(number ? { number } : {}), ...(status ? { status } : {}), items: [{ description: 'كشف', quantity: 1, unitPrice: 500 }] } })
  const claimedPaid = await invoice(null, 'paid')
  assert.equal(claimedPaid.status, 201)
  assert.equal(claimedPaid.json.data.status, 'open')

  // Numbering keeps counting past 9999.
  assert.equal((await invoice('INV-2027-9999')).status, 201)
  assert.equal((await invoice('INV-2027-10000')).status, 201)
  const next = await invoice()
  assert.equal(next.status, 201)
  assert.equal(next.json.data.number, 'INV-2027-10001')
})
