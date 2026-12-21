import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-deposit$2')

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

test('a deposit taken at booking sits in the balance, then pays part of the visit, and the rest adds up to the total', async () => {
  const register = await request('/auth/register', { method: 'POST', body: { fullName: 'Dr Owner', email: 'owner@deposit.test', phone: '+201000000800', password: 'password123' } })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Deposit Clinic', slug: 'deposit-clinic', type: 'general', phone: '+201000000801', email: 'clinic@deposit.test', address: 'Street 1', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Sessions', department: 'general' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Session', durationMinutes: 45, price: 350 } })).json.data.id
  const allWeek = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' }))
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Salma', lastName: 'Test', specialtyId, email: 'salma@deposit.test', phone: '+201000000802', serviceIds: [serviceId], workingHours: allWeek },
  })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Nour', lastName: 'Test', phone: '+201000000803', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id

  // Booked with 100 by Vodafone Cash.
  const booked = await request('/appointments', {
    method: 'POST',
    ...owner,
    body: { patientId, doctorId, specialtyId, serviceId, date: '2027-06-07', startTime: '10:00', status: 'confirmed', deposit: { amount: 100, method: 'wallet' } },
  })
  assert.equal(booked.status, 201)
  const appointmentId = booked.json.data.id
  assert.equal(booked.json.data.deposit.amount, 100)
  assert.equal(booked.json.data.deposit.method, 'wallet')
  const balance = async () => (await request(`/payments/balances/${patientId}`, owner)).json.data
  assert.equal((await balance()).balance, 100)
  assert.equal((await balance()).history[0].appointmentId, appointmentId)
  // The deposit is this patient's money: the visit can't move to someone else.
  const otherId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Other', lastName: 'Test', phone: '+201000000809', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  assert.equal((await request(`/appointments/${appointmentId}`, { method: 'PATCH', ...owner, body: { patientId: otherId } })).status, 409)

  // A visit moved to another patient: the link sent to the first one stops working, the new one works.
  const plain = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date: '2027-06-15', startTime: '10:00', status: 'confirmed' } })).json.data
  assert.equal((await request(`/public/visits/${plain.visitToken}`)).status, 200)
  const moved = await request(`/appointments/${plain.id}`, { method: 'PATCH', ...owner, body: { patientId: otherId } })
  assert.equal(moved.status, 200)
  assert.equal((await request(`/public/visits/${plain.visitToken}`)).status, 404)
  assert.notEqual(moved.json.data.visitToken, plain.visitToken)
  assert.equal((await request(`/public/visits/${moved.json.data.visitToken}`)).status, 200)

  // A deposit that can't be taken leaves no visit behind.
  const usdId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Online', durationMinutes: 45, price: 50, currency: 'USD' } })).json.data.id
  await request(`/doctors/${doctorId}`, { method: 'PATCH', ...owner, body: { serviceIds: [serviceId, usdId] } })
  // The visit holding a pound deposit can't move to the dollar service.
  assert.equal((await request(`/appointments/${appointmentId}`, { method: 'PATCH', ...owner, body: { serviceId: usdId } })).status, 409)
  const before = (await request('/appointments', owner)).json.data.length
  const refused = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: usdId, date: '2027-06-16', startTime: '10:00', status: 'confirmed', deposit: { amount: 100, method: 'cash' } } })
  assert.equal(refused.status, 400)
  assert.equal((await request('/appointments', owner)).json.data.length, before)

  // A clinician who stopped working keeps their past visits editable.
  await request(`/doctors/${doctorId}`, { method: 'PATCH', ...owner, body: { status: 'on-leave' } })
  assert.equal((await request(`/appointments/${moved.json.data.id}`, { method: 'PATCH', ...owner, body: { notes: 'Fixed later' } })).status, 200)
  await request(`/doctors/${doctorId}`, { method: 'PATCH', ...owner, body: { status: 'active' } })

  // Corrected to 150 by InstaPay.
  const changed = await request(`/appointments/${appointmentId}/deposit`, { method: 'PUT', ...owner, body: { amount: 150, method: 'instapay' } })
  assert.equal(changed.status, 200)
  assert.deepEqual([changed.json.data.deposit.amount, changed.json.data.deposit.method], [150, 'instapay'])
  assert.equal((await balance()).balance, 150)
  // The change is new money in and out, so the drawer of the day sees it: the 100 by wallet
  // goes back and 150 by InstaPay comes in; the first entry stays as it was.
  const moves = (await balance()).history.filter((item) => item.appointmentId === appointmentId)
  assert.deepEqual(moves.map((item) => [item.kind, item.amount, item.method]).sort(), [['deposit', 100, 'wallet'], ['deposit', 150, 'instapay'], ['withdraw', 100, 'wallet']].sort())

  // The visit's invoice starts with the deposit paid.
  const invoice = (await request('/invoices', {
    method: 'POST',
    ...owner,
    body: { patientId, appointmentId, issuedOn: '2027-06-07', dueOn: '2027-06-07', items: [{ description: 'Session', quantity: 1, unitPrice: 350 }] },
  })).json.data
  assert.equal(invoice.status, 'partial')
  const payments = async () => (await request(`/payments?invoiceId=${invoice.id}`, owner)).json.data
  assert.deepEqual((await payments()).map((item) => [item.amount, item.method, item.fromDeposit]), [[150, 'balance', true]])
  assert.equal((await balance()).balance, 0)

  // Once it paid into the invoice, the deposit can't be changed from the booking.
  assert.equal((await request(`/appointments/${appointmentId}/deposit`, { method: 'PUT', ...owner, body: { amount: 50, method: 'cash' } })).status, 409)

  // The rest in cash settles the 350.
  assert.equal((await request('/payments', { method: 'POST', ...owner, body: { invoiceId: invoice.id, amount: 200, method: 'cash', paidOn: '2027-06-07' } })).status, 201)
  const all = await payments()
  assert.equal(all.reduce((sum, item) => sum + item.amount, 0), 350)
  assert.equal((await request(`/invoices/${invoice.id}`, owner)).json.data.status, 'paid')

  // Taking off a deposit that is still in the balance gives it back to no one twice.
  const other = (await request('/appointments', {
    method: 'POST',
    ...owner,
    body: { patientId, doctorId, specialtyId, serviceId, date: '2027-06-08', startTime: '10:00', status: 'confirmed', deposit: { amount: 80, method: 'cash' } },
  })).json.data
  assert.equal((await balance()).balance, 80)
  const removed = await request(`/appointments/${other.id}/deposit`, { method: 'PUT', ...owner, body: { amount: 0, method: 'cash' } })
  assert.equal(removed.json.data.deposit, null)
  assert.equal((await balance()).balance, 0)

  // A series: every session is paid its own deposit.
  const series = await request('/appointments/series', {
    method: 'POST',
    ...owner,
    body: { patientId, doctorId, specialtyId, serviceId, date: '2027-06-14', startTime: '10:00', status: 'confirmed', deposit: { amount: 50, method: 'instapay' }, repeat: { every: 'week', count: 3 } },
  })
  assert.equal(series.status, 201)
  assert.deepEqual(series.json.data.created.map((item) => item.deposit?.amount), [50, 50, 50])
  assert.equal((await balance()).balance, 150)

  // A doctor can book but not take money.
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Doc', email: 'salma@deposit.test', phone: '+201000000804', role: 'doctor', status: 'active', password: 'password123' } })
  const doc = { token: (await request('/auth/login', { method: 'POST', body: { email: 'salma@deposit.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  assert.equal((await request(`/appointments/${other.id}/deposit`, { method: 'PUT', ...doc, body: { amount: 50, method: 'cash' } })).status, 403)
})
