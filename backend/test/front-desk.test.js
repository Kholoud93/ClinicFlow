import assert from 'node:assert/strict'
import test from 'node:test'

// These run against their own database, so they never race the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-desk$2')

const { default: mongoose } = await import('mongoose')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { clinicToday, addDays } = await import('../src/utils/clinic-time.js')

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

/** A working day (Sunday to Thursday) on or after `offset` days from today in Cairo. */
function workday(offset) {
  let date = addDays(clinicToday('Africa/Cairo'), offset)
  while ([5, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay())) date = addDays(date, 1)
  return date
}

async function setUpClinic() {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Desk Owner', email: 'desk-owner@example.com', phone: '+201000000900', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Desk Clinic', slug: 'desk-clinic', type: 'general', phone: '+201000000901', email: 'desk@clinic.test', address: 'Street 90', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    const created = await request('/staff', { method: 'POST', ...owner, body: { fullName: `Desk ${role}`, email, phone, role, status: 'active', password: 'password123' } })
    assert.equal(created.status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const desk = await addStaff('receptionist', 'desk@desk.test', '+201000000902')
  const doctor = await addStaff('doctor', 'doctor@desk.test', '+201000000903')
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal medicine', department: 'general' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Check-up', durationMinutes: 20, price: 400 } })).json.data.id
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Mona', lastName: 'Sherif', specialtyId, email: 'doctor@desk.test', phone: '+201000000904', serviceIds: [serviceId] },
  })).json.data.id
  const addPatient = async (firstName, phone) => (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName, lastName: 'Test', phone, dateOfBirth: '1990-01-01', gender: 'female' },
  })).json.data.id
  return { owner, desk, doctor, specialtyId, serviceId, doctorId, addPatient }
}

test('front desk: drawer closing, follow-ups due and the end-of-day summary', async () => {
  const { owner, desk, doctor, specialtyId, serviceId, doctorId, addPatient } = await setUpClinic()
  const today = clinicToday('Africa/Cairo')
  const patientId = await addPatient('Huda', '+201000000905')

  // --- Drawer -----------------------------------------------------------
  assert.equal((await request('/cash-drawer/current', doctor)).status, 403)
  const empty = await request('/cash-drawer/current', desk)
  assert.equal(empty.status, 200)
  assert.equal(empty.json.data.expectedCash, 0)
  assert.equal(empty.json.data.lastClosing, null)
  assert.equal(empty.json.data.ownerPhone, '+201000000900')

  const invoice = (await request('/invoices', {
    method: 'POST',
    ...desk,
    body: { patientId, issuedOn: today, dueOn: today, items: [{ description: 'Check-up', quantity: 1, unitPrice: 600 }] },
  })).json.data
  const pay = (amount, method) => request('/payments', { method: 'POST', ...desk, body: { invoiceId: invoice.id, amount, method, paidOn: today } })
  const cashPayment = (await pay(400, 'cash')).json.data
  assert.equal((await pay(200, 'instapay')).status, 201)
  assert.equal((await request(`/payments/balances/${patientId}/deposit`, { method: 'POST', ...desk, body: { amount: 300, method: 'cash', date: today } })).status, 201)
  assert.equal((await request(`/payments/${cashPayment.id}/refund`, { method: 'POST', ...owner, body: { amount: 100, paidOn: today, reason: 'Overcharged' } })).status, 201)
  assert.equal((await request(`/payments/balances/${patientId}/withdraw`, { method: 'POST', ...owner, body: { amount: 50, method: 'cash', date: today } })).status, 201)
  // Paying from the balance moves no money through the drawer.
  const second = (await request('/invoices', {
    method: 'POST',
    ...desk,
    body: { patientId, issuedOn: today, dueOn: today, items: [{ description: 'Follow-up', quantity: 1, unitPrice: 100 }] },
  })).json.data
  assert.equal((await request('/payments', { method: 'POST', ...desk, body: { invoiceId: second.id, amount: 100, method: 'balance', paidOn: today } })).status, 201)

  const open = (await request('/cash-drawer/current', desk)).json.data
  assert.equal(open.expectedCash, 550) // 400 + 300 - 100 - 50
  assert.equal(open.byMethod.instapay, 200)
  assert.equal(open.movements.length, 5)
  assert.equal(open.movements[0].patientName, 'Huda Test')

  assert.equal((await request('/cash-drawer/close', { method: 'POST', ...desk, body: { countedCash: -5 } })).status, 400)
  const closed = await request('/cash-drawer/close', { method: 'POST', ...desk, body: { countedCash: 500, notes: 'Gave change twice' } })
  assert.equal(closed.status, 201)
  assert.equal(closed.json.data.expectedCash, 550)
  assert.equal(closed.json.data.difference, -50)
  assert.equal(closed.json.data.closedByName, 'Desk receptionist')
  assert.equal(closed.json.data.movements, 5)

  // The next shift starts empty and only counts what comes after.
  const next = (await request('/cash-drawer/current', desk)).json.data
  assert.equal(next.expectedCash, 0)
  assert.equal(next.lastClosing.difference, -50)
  assert.equal((await pay(100, 'cash')).status, 201)
  assert.equal((await request('/cash-drawer/current', desk)).json.data.expectedCash, 100)
  const history = await request('/cash-drawer/closings', owner)
  assert.equal(history.json.data.length, 1)
  assert.equal(history.json.data[0].byMethod.cash, 550)

  // --- Follow-ups -------------------------------------------------------
  const visitDate = workday(-20)
  const visit = (await request('/appointments', {
    method: 'POST',
    ...desk,
    body: { patientId, doctorId, specialtyId, serviceId, date: visitDate, startTime: '10:00', status: 'confirmed' },
  })).json.data
  await request(`/appointments/${visit.id}/status`, { method: 'PATCH', ...doctor, body: { status: 'completed' } })
  const followUp = (body, who = doctor) => request(`/appointments/${visit.id}/follow-up`, { method: 'PATCH', ...who, body })
  const due = async () => (await request('/appointments/follow-ups', desk)).json.data

  assert.equal((await followUp({ followUpOn: visitDate })).status, 400)
  assert.equal((await followUp({})).status, 400)
  const set = await followUp({ followUpOn: addDays(today, -3) })
  assert.equal(set.status, 200)
  assert.equal(set.json.data.followUpOn, addDays(today, -3))

  let list = await due()
  assert.equal(list.length, 1)
  assert.equal(list[0].patientName, 'Huda Test')
  assert.equal(list[0].doctorName, 'Mona Sherif')
  assert.equal(list[0].visitDate, visitDate)

  // Booking the patient again takes them off the list; cancelling brings them back.
  const rebooked = (await request('/appointments', {
    method: 'POST',
    ...desk,
    body: { patientId, doctorId, specialtyId, serviceId, date: workday(2), startTime: '11:00', status: 'confirmed' },
  })).json.data
  assert.equal((await due()).length, 0)
  await request(`/appointments/${rebooked.id}/cancel`, { method: 'POST', ...desk, body: {} })
  assert.equal((await due()).length, 1)

  // A follow-up more than a week away is not listed yet.
  await followUp({ followUpOn: addDays(today, 20) })
  assert.equal((await due()).length, 0)
  await followUp({ followUpOn: addDays(today, 5) })
  assert.equal((await due()).length, 1)

  const contacted = await followUp({ contacted: true }, desk)
  assert.ok(contacted.json.data.followUpContactedAt)
  assert.ok((await due())[0].contactedAt)
  await followUp({ closed: true }, desk)
  assert.equal((await due()).length, 0)
  // A new date reopens it and clears the old contact.
  const reopened = await followUp({ followUpOn: addDays(today, 1) })
  assert.equal(reopened.json.data.followUpClosedAt, null)
  assert.equal(reopened.json.data.followUpContactedAt, null)
  assert.equal((await due()).length, 1)

  // --- Day summary ------------------------------------------------------
  assert.equal((await request('/reports/day-summary', desk)).status, 403)
  const summary = await request(`/reports/day-summary?date=${today}`, owner)
  assert.equal(summary.status, 200)
  // 400 cash + 200 InstaPay - 100 refunded + 100 cash after the closing; the balance payment is not income.
  assert.equal(summary.json.data.income, 600)
  assert.equal(summary.json.data.byMethod.cash, 400)
  assert.equal(summary.json.data.newPatients, 1)
  assert.equal(summary.json.data.tomorrow.date, addDays(today, 1))

  const pastDay = await request(`/reports/day-summary?date=${visitDate}`, owner)
  assert.equal(pastDay.json.data.visits.completed, 1)
  assert.equal(pastDay.json.data.doctors[0].name, 'Mona Sherif')
  assert.equal(pastDay.json.data.doctors[0].completed, 1)
})
