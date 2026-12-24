import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-split$2')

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

test('the split: the clinic keeps a fixed part, the front desk a cut of every session, the owner sees what is left', async () => {
  const register = await request('/auth/register', { method: 'POST', body: { fullName: 'Dr Owner', email: 'owner@split.test', phone: '+201000000700', password: 'password123' } })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Split Clinic', slug: 'split-clinic', type: 'general', phone: '+201000000701', email: 'clinic@split.test', address: 'Street 1', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  for (const [name, phone] of [['desk1', '+201000000702'], ['desk2', '+201000000703'], ['desk3', '+201000000704']]) {
    const created = await request('/staff', { method: 'POST', ...owner, body: { fullName: name, email: `${name}@split.test`, phone, role: 'receptionist', status: 'active', password: 'password123' } })
    assert.equal(created.status, 201)
  }
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Sessions', department: 'general' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Session', durationMinutes: 45, price: 350 } })).json.data.id
  const allWeek = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' }))
  const addDoctor = async (firstName, email, phone) => (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName, lastName: 'Test', specialtyId, email, phone, serviceIds: [serviceId], workingHours: allWeek },
  })).json.data.id
  const specialist = await addDoctor('Salma', 'salma@split.test', '+201000000705')
  // The owner sees patients too: their own doctor profile shares their email.
  const ownDoctor = await addDoctor('Owner', 'owner@split.test', '+201000000706')

  // The front desk's cuts per session: 10, 5 and 5.
  const members = (await request('/finance/staff-cuts', owner)).json.data
  assert.deepEqual(members.map((item) => item.amount), [0, 0, 0])
  const byName = Object.fromEntries(members.map((item) => [item.name, item.userId]))
  const saved = await request('/finance/staff-cuts', { method: 'PUT', ...owner, body: { cuts: [{ userId: byName.desk1, amount: 10 }, { userId: byName.desk2, amount: 5 }, { userId: byName.desk3, amount: 5 }] } })
  assert.equal(saved.status, 200)
  assert.deepEqual(saved.json.data.map((item) => [item.name, item.amount]), [['desk1', 10], ['desk2', 5], ['desk3', 5]])
  assert.equal((await request('/finance/staff-cuts', { method: 'PUT', ...owner, body: { cuts: [{ userId: '0'.repeat(24), amount: 5 }] } })).status, 400)

  // The clinic keeps 180 of each of the specialist's sessions; the specialist takes the rest.
  assert.equal((await request(`/finance/shares/${specialist}`, { method: 'PUT', ...owner, body: { type: 'clinic-fixed', value: 180 } })).status, 200)

  const visit = async (doctorId, price, firstName, phone, startTime) => {
    const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName, lastName: 'Test', phone, dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
    const appointment = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date: '2027-05-03', startTime, status: 'confirmed' } })).json.data
    for (const status of ['arrived', 'in-session', 'completed']) {
      assert.equal((await request(`/appointments/${appointment.id}/status`, { method: 'PATCH', ...owner, body: { status } })).status, 200)
    }
    const invoice = (await request('/invoices', {
      method: 'POST',
      ...owner,
      body: { patientId, appointmentId: appointment.id, issuedOn: '2027-05-03', dueOn: '2027-05-03', items: [{ description: 'Session', quantity: 1, unitPrice: price }] },
    })).json.data
    assert.equal((await request('/payments', { method: 'POST', ...owner, body: { invoiceId: invoice.id, amount: price, method: 'cash', paidOn: '2027-05-03' } })).status, 201)
  }
  await visit(specialist, 350, 'Nour', '+201000000707', '10:00')
  await visit(ownDoctor, 500, 'Hana', '+201000000708', '11:00')

  const may = '?from=2027-05-01&to=2027-05-31'
  const split = (await request(`/finance/earnings${may}`, owner)).json.data
  const row = (id) => split.clinicians.find((item) => item.doctorId === id)
  // 350 - 180 for the clinic - 20 for the front desk = 150 for the specialist.
  assert.deepEqual(
    { earned: row(specialist).earned, staffCuts: row(specialist).staffCuts, clinicNet: row(specialist).clinicNet, isOwner: row(specialist).isOwner },
    { earned: 150, staffCuts: 20, clinicNet: 180, isOwner: false },
  )
  // The owner's own session pays the front desk nothing until a cut from it is set.
  assert.deepEqual(
    { earned: row(ownDoctor).earned, staffCuts: row(ownDoctor).staffCuts, clinicNet: row(ownDoctor).clinicNet, isOwner: row(ownDoctor).isOwner },
    { earned: 0, staffCuts: 0, clinicNet: 500, isOwner: true },
  )
  assert.equal(split.clinicians[0].doctorId, ownDoctor, 'the owner\'s own sessions come first')
  assert.deepEqual(split.staff.map((item) => [item.name, item.sessions, item.earned]), [['desk1', 1, 10], ['desk2', 1, 5], ['desk3', 1, 5]])
  assert.deepEqual(
    { revenue: split.totalRevenue, earned: split.totalEarned, staff: split.totalStaff, net: split.clinicNet },
    { revenue: 850, earned: 150, staff: 20, net: 680 },
  )

  // The month's profit after paying everyone, less a rent expense.
  await request('/finance/expenses', { method: 'POST', ...owner, body: { category: 'rent', description: 'May rent', amount: 100, paidOn: '2027-05-04' } })
  const profit = (await request(`/finance/profit${may}`, owner)).json.data
  assert.deepEqual(
    { income: profit.income, expenses: profit.expenses, clinicianPay: profit.clinicianPay, staffPay: profit.staffPay, netAfterPay: profit.netAfterPay },
    { income: 850, expenses: 100, clinicianPay: 150, staffPay: 20, netAfterPay: 580 },
  )

  // From the owner's own sessions desk1 takes 30 instead of 10; desk2 takes nothing.
  // A clinician (doctor role) with a cut of 7 takes it from other sessions only, never from the owner's.
  const therapist = (await request('/staff', { method: 'POST', ...owner, body: { fullName: 'thera', email: 'thera@split.test', phone: '+201000000709', role: 'doctor', status: 'active', password: 'password123' } }))
  assert.equal(therapist.status, 201)
  const therapistId = (await request('/finance/staff-cuts', owner)).json.data.find((item) => item.name === 'thera').userId
  assert.equal((await request('/finance/staff-cuts', { method: 'PUT', ...owner, body: { cuts: [{ userId: byName.desk1, amount: 10, ownerAmount: 30 }, { userId: byName.desk2, amount: 5, ownerAmount: 0 }, { userId: byName.desk3, amount: 5 }, { userId: therapistId, amount: 7, ownerAmount: 7 }] } })).status, 200)
  const withOwner = (await request(`/finance/earnings${may}`, owner)).json.data
  const rowOf = (id) => withOwner.clinicians.find((item) => item.doctorId === id)
  assert.deepEqual([rowOf(specialist).staffCuts, rowOf(specialist).earned, rowOf(ownDoctor).staffCuts, rowOf(ownDoctor).clinicNet], [27, 143, 30, 470])
  const earnedBy = Object.fromEntries(withOwner.staff.map((item) => [item.name, item.earned]))
  assert.deepEqual(earnedBy, { desk1: 40, desk2: 5, desk3: 5, thera: 7 })
  const ownerAmounts = Object.fromEntries((await request('/finance/staff-cuts', owner)).json.data.map((item) => [item.name, item.ownerAmount]))
  assert.deepEqual(ownerAmounts, { desk1: 30, desk2: 0, desk3: null, thera: 7 })

  // The front desk sees none of this.
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk1@split.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  assert.equal((await request('/finance/staff-cuts', desk)).status, 403)
  assert.equal((await request('/finance/staff-cuts', { method: 'PUT', ...desk, body: { cuts: [] } })).status, 403)
})

test('a service sets the share of every clinician on it: a percent of the price less a fixed amount, a part, or an amount per pulse', async () => {
  const { serviceShareOf } = await import('../src/modules/finance/finance.service.js')
  assert.equal(serviceShareOf({ percent: 40, deduct: 35, deductType: 'fixed' }, 1000), 386)
  assert.equal(Math.round(serviceShareOf({ percent: 40, deduct: 100 / 3, deductType: 'percent' }, 900)), 240)
  // The sheet's laser rows, prices in piasters there and in pounds here: 732 pulses at 0.65 -> 712
  // counted -> (712 - 712 x 20 / 65) x 25% = 123.23; 282 at 0.50 -> 40.8; 340 at 0.65 -> 55.38.
  assert.equal(Math.round(serviceShareOf({ percent: 25, deduct: 20, deductType: 'per-pulse' }, 732 * 0.65, 732, 0.65) * 100) / 100, 123.23)
  assert.equal(Math.round(serviceShareOf({ percent: 25, deduct: 20, deductType: 'per-pulse' }, 282 * 0.5, 282, 0.5) * 100) / 100, 40.8)
  assert.equal(Math.round(serviceShareOf({ percent: 25, deduct: 20, deductType: 'per-pulse' }, 340 * 0.65, 340, 0.65) * 100) / 100, 55.38)
  assert.equal(serviceShareOf({ percent: 25, deduct: 20, deductType: 'per-pulse' }, 0, 0, 0.65), 0)
  assert.equal(serviceShareOf({ percent: 40, deduct: 500, deductType: 'fixed' }, 300), 0)

  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Derma Owner', email: 'owner@derma.test', phone: '+201000000720', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Derma', slug: 'derma-split', type: 'general', phone: '+201000000721', email: 'clinic@derma.test', address: 'Street 2', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Derma', department: 'general' } })).json.data.id
  const filler = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Filler', durationMinutes: 30, price: 1000, doctorShare: { percent: 40, deduct: 25, deductType: 'fixed' } } })).json.data
  assert.deepEqual(filler.doctorShare, { percent: 40, deduct: 25, deductType: 'fixed' })
  const consult = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Consult', durationMinutes: 15, price: 300 } })).json.data
  assert.equal(consult.doctorShare.percent, null)
  const allWeek = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' }))
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Rana', lastName: 'Test', specialtyId, email: 'rana@derma.test', phone: '+201000000722', serviceIds: [filler.id, consult.id], workingHours: allWeek } })).json.data.id
  // Her own share (10%) still pays on services without one.
  assert.equal((await request(`/finance/shares/${doctorId}`, { method: 'PUT', ...owner, body: { type: 'percent', value: 10 } })).status, 200)

  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Mona', lastName: 'Test', phone: '+201000000723', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const invoiceIds = []
  for (const [serviceId, price, startTime] of [[filler.id, 1000, '10:00'], [consult.id, 300, '11:00']]) {
    const appointment = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date: '2027-06-07', startTime, status: 'confirmed' } })).json.data
    assert.equal((await request(`/appointments/${appointment.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
    const invoice = await request('/invoices', { method: 'POST', ...owner, body: { patientId, appointmentId: appointment.id, issuedOn: '2027-06-07', dueOn: '2027-06-07', items: [{ description: 'x', quantity: 1, unitPrice: price }] } })
    assert.equal(invoice.status, 201)
    invoiceIds.push(invoice.json.data.id)
  }
  const earningsRow = async () => (await request('/finance/earnings?from=2027-06-01&to=2027-06-30', owner)).json.data.clinicians.find((item) => item.doctorId === doctorId)
  // An aesthetic clinic pays on collected money: nothing paid yet, nothing earned, though
  // (1000 - 25) x 40% + 300 x 10% = 420 is what the sessions will pay once paid.
  let row = await earningsRow()
  assert.equal(row.earned, 0)
  assert.equal(row.expectedEarned, 420)
  assert.equal(row.unpaidSessions, 2)
  const pay = (invoiceId, amount) => request('/payments', { method: 'POST', ...owner, body: { invoiceId, amount, method: 'cash', paidOn: '2027-06-07' } })
  // 600 of the filler's 1000: 60% of its 390.
  assert.equal((await pay(invoiceIds[0], 600)).status, 201)
  row = await earningsRow()
  assert.equal(row.earned, 234)
  assert.equal(row.revenue, 600)
  assert.equal((await pay(invoiceIds[0], 400)).status, 201)
  assert.equal((await pay(invoiceIds[1], 300)).status, 201)
  row = await earningsRow()
  assert.equal(row.earned, 420)
  assert.equal(row.unpaidSessions, 0)
  // The doctor's sheet: each charged session with the patient, the service and the share.
  const sheet = await request(`/finance/earnings/sessions?from=2027-06-01&to=2027-06-30&doctorId=${doctorId}`, owner)
  assert.equal(sheet.status, 200)
  assert.deepEqual(
    sheet.json.data.map((item) => [item.date, item.patientName, item.serviceName, item.value, item.earned]),
    [['2027-06-07', 'Mona Test', 'Filler', 1000, 390], ['2027-06-07', 'Mona Test', 'Consult', 300, 30]],
  )

  // Only finance roles see or set it.
  assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: 'desk', email: 'desk@derma.test', phone: '+201000000724', role: 'receptionist', status: 'active', password: 'password123' } })).status, 201)
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@derma.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  const seen = (await request('/services', desk)).json.data
  assert.equal(seen.length, 2)
  assert.ok(seen.every((item) => !('doctorShare' in item)))
  assert.equal((await request('/finance/earnings/sessions?from=2027-06-01&to=2027-06-30', desk)).status, 403)
  assert.equal((await request(`/services/${filler.id}`, { method: 'PATCH', ...desk, body: { doctorShare: { percent: 90, deduct: 0, deductType: 'fixed' } } })).status, 403)
  const publicServices = (await request('/public/clinics/derma-split/services')).json.data
  assert.ok(publicServices.every((item) => !('doctorShare' in item)))

  // Paid ahead for a session later in the month: its share shows as due later, not earned yet.
  const ahead = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: filler.id, date: '2027-06-20', startTime: '10:00', status: 'confirmed' } })).json.data
  const aheadInvoice = (await request('/invoices', { method: 'POST', ...owner, body: { patientId, appointmentId: ahead.id, issuedOn: '2027-06-07', dueOn: '2027-06-07', items: [{ description: 'x', quantity: 1, unitPrice: 1000 }] } })).json.data
  assert.equal((await pay(aheadInvoice.id, 1000)).status, 201)
  row = await earningsRow()
  assert.equal(row.earned, 420)
  assert.equal(row.dueLater, 390)
  assert.equal(row.dueLaterSessions, 1)
})
