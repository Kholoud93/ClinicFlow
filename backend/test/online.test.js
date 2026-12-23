import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-online$2')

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

test('online sessions: pounds and dollars apart, their own pay and desk cut, and a filter for the clinician', async () => {
  const register = await request('/auth/register', { method: 'POST', body: { fullName: 'Dr Owner', email: 'owner@online.test', phone: '+201000000900', password: 'password123' } })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Online Clinic', slug: 'online-clinic', type: 'general', phone: '+201000000901', email: 'clinic@online.test', address: 'Street 1', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  for (const [name, phone] of [['desk1', '+201000000902'], ['desk2', '+201000000903'], ['desk3', '+201000000904']]) {
    assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: name, email: `${name}@online.test`, phone, role: 'receptionist', status: 'active', password: 'password123' } })).status, 201)
  }
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Sessions', department: 'general' } })).json.data.id
  const addService = async (body) => (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 45, ...body } })).json.data
  const inClinic = await addService({ name: 'Session', price: 350 })
  const onlineEgypt = await addService({ name: 'Online (Egypt)', price: 1000, mode: 'online' })
  const onlineAbroad = await addService({ name: 'Online (abroad)', price: 100, mode: 'online', currency: 'USD' })
  assert.equal(onlineAbroad.currency, 'USD')
  assert.equal(inClinic.currency, 'EGP')
  const allWeek = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' }))
  const specialist = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Salma', lastName: 'Test', specialtyId, email: 'salma@online.test', phone: '+201000000905', serviceIds: [inClinic.id, onlineEgypt.id], workingHours: allWeek },
  })).json.data.id
  // Dollar sessions are the owner's own: only the owner's profile gives them.
  const ownerDoctor = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Dr', lastName: 'Owner', specialtyId, email: 'owner@online.test', phone: '+201000000910', serviceIds: [onlineAbroad.id], workingHours: allWeek },
  })).json.data.id

  // In the clinic: the clinic keeps 180 and the three desks 10, 5 and 5.
  // Online: the clinic keeps 300 and only the first desk takes 5.
  assert.equal((await request(`/finance/shares/${specialist}`, { method: 'PUT', ...owner, body: { type: 'clinic-fixed', value: 180 } })).status, 200)
  assert.equal((await request(`/finance/shares/${specialist}/online`, { method: 'PUT', ...owner, body: { type: 'clinic-fixed', value: 300 } })).status, 200)
  const members = (await request('/finance/staff-cuts', owner)).json.data
  const byName = Object.fromEntries(members.map((item) => [item.name, item.userId]))
  const saved = await request('/finance/staff-cuts', {
    method: 'PUT',
    ...owner,
    body: { cuts: [{ userId: byName.desk1, amount: 10, onlineAmount: 5 }, { userId: byName.desk2, amount: 5 }, { userId: byName.desk3, amount: 5 }] },
  })
  assert.deepEqual(saved.json.data.map((item) => [item.name, item.amount, item.onlineAmount]), [['desk1', 10, 5], ['desk2', 5, 0], ['desk3', 5, 0]])

  const visit = async (service, price, firstName, phone, startTime, doctorId = specialist) => {
    const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName, lastName: 'Test', phone, dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
    const appointment = (await request('/appointments', {
      method: 'POST',
      ...owner,
      body: { patientId, doctorId, specialtyId, serviceId: service.id, date: '2027-07-05', startTime, status: 'confirmed', ...(service.mode === 'online' ? { mode: 'online' } : {}) },
    })).json.data
    for (const status of ['arrived', 'in-session', 'completed']) {
      assert.equal((await request(`/appointments/${appointment.id}/status`, { method: 'PATCH', ...owner, body: { status } })).status, 200)
    }
    const invoice = (await request('/invoices', {
      method: 'POST',
      ...owner,
      body: { patientId, appointmentId: appointment.id, issuedOn: '2027-07-05', dueOn: '2027-07-05', items: [{ description: service.name, quantity: 1, unitPrice: price }] },
    })).json.data
    assert.equal(invoice.currency, service.currency)
    return { invoice, patientId }
  }
  const pay = async (invoiceId, amount, method = 'cash') => request('/payments', { method: 'POST', ...owner, body: { invoiceId, amount, method, paidOn: '2027-07-05' } })
  const a = await visit(inClinic, 350, 'Nour', '+201000000906', '10:00')
  const b = await visit(onlineEgypt, 1000, 'Hana', '+201000000907', '11:00')
  const c = await visit(onlineAbroad, 100, 'Sara', '+201000000908', '12:00', ownerDoctor)
  assert.equal((await pay(a.invoice.id, 350)).status, 201)
  assert.equal((await pay(b.invoice.id, 1000, 'instapay')).status, 201)
  // The balance is in pounds: it can't pay a dollar invoice.
  await request(`/payments/balances/${c.patientId}/deposit`, { method: 'POST', ...owner, body: { amount: 500, method: 'cash', date: '2027-07-05' } })
  assert.equal((await pay(c.invoice.id, 100, 'balance')).status, 409)
  const dollars = await pay(c.invoice.id, 100, 'transfer')
  assert.equal(dollars.status, 201)
  assert.equal(dollars.json.data.currency, 'USD')

  const july = '?from=2027-07-01&to=2027-07-31'
  const all = (await request(`/finance/earnings${july}`, owner)).json.data
  const row = all.clinicians.find((item) => item.doctorId === specialist)
  // Pounds: 350 - 180 - 20 = 150, and online 1000 - 300 - 5 = 695.
  assert.deepEqual(
    { sessions: row.sessions, online: row.onlineSessions, revenue: row.revenue, earned: row.earned, staffCuts: row.staffCuts, clinicNet: row.clinicNet },
    { sessions: 2, online: 1, revenue: 1350, earned: 845, staffCuts: 25, clinicNet: 480 },
  )
  assert.deepEqual(row.usd, { sessions: 0, onlineSessions: 0, revenue: 0, earned: 0, clinicNet: 0 })
  // The dollar session is the owner's, with no share: it all stays with the clinic.
  const ownerRow = all.clinicians.find((item) => item.doctorId === ownerDoctor)
  assert.deepEqual(ownerRow.usd, { sessions: 1, onlineSessions: 1, revenue: 100, earned: 0, clinicNet: 100 })
  assert.deepEqual(all.staff.map((item) => [item.name, item.sessions, item.earned]), [['desk1', 2, 15], ['desk2', 1, 5], ['desk3', 1, 5]])
  assert.deepEqual(all.usd, { totalRevenue: 100, totalEarned: 0, clinicNet: 100 })

  // The dollar accounts on their own: the invoice, who it was for, and how it was paid.
  const usd = (await request(`/finance/usd${july}`, owner)).json.data
  assert.deepEqual(usd.totals, { invoices: 1, invoiced: 100, collected: 100, due: 0 })
  assert.deepEqual(usd.byMethod, { transfer: 100 })
  assert.deepEqual(
    [usd.invoices[0].patientName, usd.invoices[0].doctorName, usd.invoices[0].mode, usd.invoices[0].paid],
    ['Sara Test', 'Dr Owner', 'online', 100],
  )
  assert.deepEqual(usd.payments.map((item) => [item.method, item.amount, item.patientName]), [['transfer', 100, 'Sara Test']])

  // Only online sessions: only the first desk had a cut.
  const online = (await request(`/finance/earnings${july}&mode=online`, owner)).json.data
  const onlineRow = online.clinicians.find((item) => item.doctorId === specialist)
  assert.deepEqual([onlineRow.sessions, onlineRow.revenue, onlineRow.earned, onlineRow.usd.revenue, onlineRow.usd.earned], [1, 1000, 695, 0, 0])
  assert.deepEqual(online.staff.map((item) => [item.name, item.sessions, item.earned]), [['desk1', 1, 5]])

  // Profit: pounds and dollars apart.
  const profit = (await request(`/finance/profit${july}`, owner)).json.data
  assert.deepEqual([profit.income, profit.clinicianPay, profit.staffPay], [1350, 845, 25])
  assert.deepEqual(profit.usd, { income: 100, clinicianPay: 0, netAfterPay: 100 })

  // The clinician sees their own sessions and pay, with an online filter, without finance rights.
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Salma', email: 'salma@online.test', phone: '+201000000909', role: 'doctor', status: 'active', password: 'password123' } })
  const salma = { token: (await request('/auth/login', { method: 'POST', body: { email: 'salma@online.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  assert.equal((await request(`/finance/earnings${july}`, salma)).status, 403)
  const mine = (await request(`/finance/mine${july}&mode=online`, salma)).json.data
  assert.deepEqual(
    { sessions: mine.sessions, revenue: mine.revenue, earned: mine.earned, usd: mine.usd },
    { sessions: 1, revenue: 1000, earned: 695, usd: { revenue: 0, earned: 0 } },
  )
  assert.equal(mine.hasShare, true)
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk1@online.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  assert.equal((await request(`/finance/mine${july}`, desk)).status, 404)
  // The owner's own card: their sessions are theirs (no desk cut from them until one is set), not zero for lack of a share.
  const ownerMine = (await request(`/finance/mine${july}`, owner)).json.data
  assert.deepEqual(
    { sessions: ownerMine.sessions, earned: ownerMine.earned, usd: ownerMine.usd, owner: ownerMine.owner, staffCuts: ownerMine.staffCuts },
    { sessions: 1, earned: 0, usd: { revenue: 100, earned: 100 }, owner: true, staffCuts: 0 },
  )
  assert.equal(ownerMine.hasShare, true)
  // A desk cut from the owner's sessions is in pounds only: the owner's dollar session pays none.
  assert.equal((await request('/finance/staff-cuts', {
    method: 'PUT',
    ...owner,
    body: { cuts: [{ userId: byName.desk1, amount: 10, onlineAmount: 5, ownerAmount: 50 }, { userId: byName.desk2, amount: 5 }, { userId: byName.desk3, amount: 5 }] },
  })).status, 200)
  const withOwnerCut = (await request(`/finance/earnings${july}`, owner)).json.data
  assert.equal(withOwnerCut.clinicians.find((item) => item.doctorId === ownerDoctor).staffCuts, 0)
  assert.equal(withOwnerCut.staff.find((item) => item.name === 'desk1').earned, 15)
  // A share left on the owner's profile changes nothing: their sessions stay theirs.
  assert.equal((await request(`/finance/shares/${ownerDoctor}`, { method: 'PUT', ...owner, body: { type: 'percent', value: 80 } })).status, 200)
  const ownerShared = (await request(`/finance/mine${july}`, owner)).json.data
  assert.deepEqual({ earned: ownerShared.earned, usd: ownerShared.usd, owner: ownerShared.owner }, { earned: 0, usd: { revenue: 100, earned: 100 }, owner: true })
  const report = (await request(`/finance/earnings${july}`, owner)).json.data.clinicians.find((item) => item.doctorId === ownerDoctor)
  assert.deepEqual([report.isOwner, report.share], [true, { type: 'percent', value: 80 }])
  // A clinician who isn't the owner keeps only their share.
  assert.equal(mine.owner, false)
})
