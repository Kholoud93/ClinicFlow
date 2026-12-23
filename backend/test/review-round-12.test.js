import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round12$2')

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

test('dollar invoices by hand, dollar pulses beside a pound package in earnings, deposits on a service turned dollars', async () => {
  const today = clinicToday('Africa/Cairo')
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Twelve Owner', email: 'owner@round12.test', phone: '+201000001200', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Twelve', slug: 'round-twelve', type: 'general', phone: '+201000001201', email: 'clinic@round12.test', address: 'Street 120', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const service = async (body) => (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, ...body } })).json.data.id
  const visitId = await service({ name: 'Visit', price: 400 })
  const laserId = await service({ name: 'Laser', price: 0, pricePerPulse: 2, currency: 'USD' })
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '00:00', end: '23:59' }))
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Twelve', lastName: 'Owner', specialtyId, email: 'owner@round12.test', phone: '+201000001202', serviceIds: [visitId, laserId], workingHours: hours } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'One', lastName: 'Twelve', phone: '+201000001210', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id

  // An invoice made by hand for dollar services is saved in dollars.
  const byHand = await request('/invoices', { method: 'POST', ...owner, body: { patientId, issuedOn: today, dueOn: today, currency: 'USD', items: [{ description: 'Laser', quantity: 100, unitPrice: 0.75 }] } })
  assert.equal(byHand.status, 201, JSON.stringify(byHand.json))
  assert.equal(byHand.json.data.currency, 'USD')

  // 1200 pulses: 1000 from a pound package (1500 EGP), 200 billed at $2 each.
  const packId = (await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: '1000 pulses', unit: 'pulses', pulseCount: 1000, price: 1500, validityDays: 365 } })).json.data.id
  const enrollment = (await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId: packId, patientId, purchasedOn: today } })).json.data
  assert.equal((await request('/payments', { method: 'POST', ...owner, body: { invoiceId: enrollment.invoiceId, amount: 1500, method: 'cash', paidOn: today } })).status, 201)
  const laser = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: laserId, date: today, startTime: '00:00', status: 'arrived' } })).json.data
  assert.equal((await request(`/appointments/${laser.id}/pulses`, { method: 'PATCH', ...owner, body: { pulses: 1200 } })).status, 200)
  assert.equal((await request(`/appointments/${laser.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
  const bill = await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: laser.id } })
  assert.equal(bill.status, 201, JSON.stringify(bill.json))
  assert.equal(bill.json.data.currency, 'USD')
  const earnings = (await request(`/finance/earnings?from=${today}&to=${today}`, { ...owner })).json.data
  const row = earnings.clinicians.find((item) => item.doctorId === doctorId)
  assert.equal(row.revenue, 1500)
  assert.equal(row.usd.revenue, 400)

  // A service with a booked pound deposit isn't turned into dollars.
  const held = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: visitId, date: addDays(today, 3), startTime: '10:00', status: 'confirmed', deposit: { amount: 100, method: 'cash' } } })
  assert.equal(held.status, 201, JSON.stringify(held.json))
  const turned = await request(`/services/${visitId}`, { method: 'PATCH', ...owner, body: { currency: 'USD' } })
  assert.equal(turned.status, 409)
  assert.match(turned.json.message, /deposit/)
})
