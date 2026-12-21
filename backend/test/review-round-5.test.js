import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round5$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { clinicToday } = await import('../src/utils/clinic-time.js')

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

test('draft claims, dollars in the drawer, and line prices only the owner may lower', async () => {
  const today = clinicToday('Africa/Cairo')
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Round Owner', email: 'owner@round5.test', phone: '+201000000500', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Five', slug: 'round-five', type: 'general', phone: '+201000000501', email: 'clinic@round5.test', address: 'Street 50', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Round Desk', email: 'desk@round5.test', phone: '+201000000502', role: 'receptionist', status: 'active', password: 'password123' } })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@round5.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Visit', durationMinutes: 30, price: 500 } })).json.data.id
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '00:00', end: '23:59' }))
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Five', specialtyId, email: 'dr@round5.test', phone: '+201000000503', serviceIds: [serviceId], workingHours: hours } })).json.data.id
  const contractId = (await request('/contracts', { method: 'POST', ...owner, body: { name: 'Company', kind: 'company', coveragePercent: 50 } })).json.data.id
  const patient = async (firstName, phone, extra = {}) => (await request('/patients', { method: 'POST', ...owner, body: { firstName, lastName: 'Five', phone, dateOfBirth: '1990-01-01', gender: 'female', ...extra } })).json.data.id
  const visit = async (patientId, startTime, extra = {}) => {
    const booked = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date: today, startTime, status: 'arrived', ...extra } })
    assert.equal(booked.status, 201, JSON.stringify(booked.json))
    assert.equal((await request(`/appointments/${booked.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
    return booked.json.data.id
  }

  // A contract visit's invoice saved as a draft isn't a claim yet: not listed, and can't be paid.
  const member = await patient('Member', '+201000000504', { contractId })
  const contractVisit = await visit(member, '01:00', { payer: 'contract' })
  const draft = await request('/invoices', { method: 'POST', ...owner, body: { patientId: member, appointmentId: contractVisit, issuedOn: today, dueOn: today, status: 'draft', items: [{ description: 'Visit', quantity: 1, unitPrice: 500 }] } })
  assert.equal(draft.status, 201, JSON.stringify(draft.json))
  assert.equal(draft.json.data.status, 'draft')
  assert.equal((await request('/contracts/claims', owner)).json.data.items.length, 0)
  assert.equal((await request('/contracts/claims/pay', { method: 'POST', ...owner, body: { invoiceIds: [draft.json.data.id], paidOn: today } })).status, 409)
  assert.equal((await request(`/invoices/${draft.json.data.id}`, owner)).json.data.status, 'draft')
  // Issued, it is a claim like any other.
  assert.equal((await request(`/invoices/${draft.json.data.id}`, { method: 'PATCH', ...owner, body: { status: 'open' } })).status, 200)
  assert.equal((await request('/contracts/claims', owner)).json.data.items.length, 1)

  // The desk bills a visit at no less than its price, and can raise a line but never lower it.
  const huda = await patient('Huda', '+201000000505')
  const hudaVisit = await visit(huda, '02:00')
  const cheap = await request('/invoices', { method: 'POST', ...desk, body: { patientId: huda, appointmentId: hudaVisit, issuedOn: today, dueOn: today, items: [{ description: 'Visit', quantity: 1, unitPrice: 1 }] } })
  assert.equal(cheap.status, 403)
  const fair = await request('/invoices', { method: 'POST', ...desk, body: { patientId: huda, appointmentId: hudaVisit, issuedOn: today, dueOn: today, items: [{ description: 'Visit', quantity: 1, unitPrice: 500 }] } })
  assert.equal(fair.status, 201, JSON.stringify(fair.json))
  const invoiceId = fair.json.data.id
  assert.equal((await request(`/invoices/${invoiceId}`, { method: 'PATCH', ...desk, body: { items: [{ description: 'Visit', quantity: 1, unitPrice: 1 }] } })).status, 403)
  assert.equal((await request(`/invoices/${invoiceId}`, { method: 'PATCH', ...desk, body: { items: [{ description: 'Visit', quantity: 1, unitPrice: 500 }, { description: 'Dressing', quantity: 1, unitPrice: 50 }] } })).status, 200)
  // The owner still can.
  assert.equal((await request(`/invoices/${invoiceId}`, { method: 'PATCH', ...owner, body: { items: [{ description: 'Visit', quantity: 1, unitPrice: 300 }] } })).status, 200)

  // Dollar cash shows in the drawer's dollar totals, never in the pounds expected.
  const usdInvoice = (await request('/invoices', { method: 'POST', ...owner, body: { patientId: huda, issuedOn: today, dueOn: today, currency: 'USD', items: [{ description: 'Abroad', quantity: 1, unitPrice: 50 }] } })).json.data
  assert.equal((await request('/payments', { method: 'POST', ...desk, body: { invoiceId: usdInvoice.id, amount: 50, method: 'cash', paidOn: today } })).status, 201)
  assert.equal((await request('/payments', { method: 'POST', ...desk, body: { invoiceId, amount: 100, method: 'cash', paidOn: today } })).status, 201)
  const drawer = (await request('/cash-drawer/current', desk)).json.data
  assert.equal(drawer.byMethodUsd.cash, 50)
  assert.equal(drawer.expectedCash, 100)
  const closed = (await request('/cash-drawer/close', { method: 'POST', ...desk, body: { countedCash: 100 } })).json.data
  assert.equal(closed.expectedCash, 100)
  assert.equal(closed.byMethodUsd.cash, 50)
})
