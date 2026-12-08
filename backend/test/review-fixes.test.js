import assert from 'node:assert/strict'
import test from 'node:test'

// Regression tests for the code-review fixes. They run against their own database.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-review$2')

const { default: mongoose } = await import('mongoose')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { clinicToday, addDays } = await import('../src/utils/clinic-time.js')
const { Invoice } = await import('../src/modules/invoices/invoice.model.js')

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

const allWeek = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' }))

async function setUpClinic() {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Review Owner', email: 'review-owner@example.com', phone: '+201000007700', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Review Clinic', slug: 'review-clinic', type: 'general', phone: '+201000007701', email: 'review@clinic.test', address: 'Street 77', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    const created = await request('/staff', { method: 'POST', ...owner, body: { fullName: `Review ${role}`, email, phone, role, status: 'active', password: 'password123' } })
    assert.equal(created.status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const admin = await addStaff('admin', 'admin@review.test', '+201000007702')
  const desk = await addStaff('receptionist', 'desk@review.test', '+201000007703')
  const doctor = await addStaff('doctor', 'doctor@review.test', '+201000007704')
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal medicine', department: 'general' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Check-up', durationMinutes: 20, price: 400 } })).json.data.id
  const addDoctor = async (firstName, email, phone) => (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName, lastName: 'Review', specialtyId, email, phone, serviceIds: [serviceId], workingHours: allWeek },
  })).json.data.id
  const doctorId = await addDoctor('Mona', 'doctor@review.test', '+201000007705')
  const otherDoctorId = await addDoctor('Sami', 'other@review.test', '+201000007706')
  const addPatient = async (firstName, phone) => (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName, lastName: 'Test', phone, email: `${firstName.toLowerCase()}@private.test`, dateOfBirth: '1990-01-01', gender: 'female' },
  })).json.data.id
  return { owner, admin, desk, doctor, specialtyId, serviceId, doctorId, otherDoctorId, addPatient }
}

let ctx
const setUp = async () => {
  ctx ??= await setUpClinic()
  return ctx
}

test('online booking with someone else\'s phone shows nothing stored about them', async () => {
  await setUp()
  const { specialtyId, serviceId, doctorId, addPatient } = ctx
  await addPatient('Victim', '+201000007710')
  const date = addDays(clinicToday('Africa/Cairo'), 5)
  const booking = await request('/public/clinics/review-clinic/bookings', {
    method: 'POST',
    body: { specialtyId, doctorId, serviceId, date, startTime: '10:00', firstName: 'Attacker', lastName: 'Xx', phone: '+201000007710', dateOfBirth: '1990-01-01', gender: 'male' },
  })
  assert.equal(booking.status, 201)
  const data = booking.json.data
  assert.equal(data.patient.firstName, 'Attacker')
  assert.equal(data.patient.email, '')
  assert.equal(data.appointment.visitToken, undefined)
  assert.ok(!JSON.stringify(data).includes('victim@private.test'))
  assert.ok(!JSON.stringify(data).includes('Victim'))
  // Staff can see the name the booker typed.
  assert.match(data.appointment.notes, /Booked online as: Attacker Xx/)
})

test('online bookings in the past or more than a year ahead are refused', async () => {
  await setUp()
  const { specialtyId, serviceId, doctorId } = ctx
  const body = (date) => ({ specialtyId, doctorId, serviceId, date, startTime: '10:00', firstName: 'Late', lastName: 'Comer', phone: '+201000007720', dateOfBirth: '1990-01-01', gender: 'female' })
  assert.equal((await request('/public/clinics/review-clinic/bookings', { method: 'POST', body: body('2020-01-06') })).status, 400)
  const far = addDays(clinicToday('Africa/Cairo'), 400)
  assert.equal((await request('/public/clinics/review-clinic/bookings', { method: 'POST', body: body(far) })).status, 400)
})

test('clinicians book only their own patients on their own calendar', async () => {
  await setUp()
  const { owner, doctor, specialtyId, serviceId, doctorId, otherDoctorId, addPatient } = ctx
  const notMine = await addPatient('Stranger', '+201000007730')
  const date = addDays(clinicToday('Africa/Cairo'), 6)
  const book = (who, patientId, onDoctor, startTime) => request('/appointments', { method: 'POST', ...who, body: { patientId, doctorId: onDoctor, specialtyId, serviceId, date, startTime } })
  assert.equal((await book(doctor, notMine, doctorId, '09:00')).status, 404)
  assert.equal((await book(doctor, notMine, otherDoctorId, '09:00')).status, 403)
  // Still no access to that patient's file afterwards.
  assert.equal((await request(`/medical-records?patientId=${notMine}`, doctor)).json.data?.length ?? 0, 0)
  // Once reception books the patient with this doctor, the doctor can book the follow-up.
  assert.equal((await book(owner, notMine, doctorId, '09:00')).status, 201)
  assert.equal((await book(doctor, notMine, doctorId, '11:00')).status, 201)
})

test('an admin cannot suspend or edit the clinic owner', async () => {
  await setUp()
  const { owner, admin } = ctx
  const staff = (await request('/staff', owner)).json.data
  const ownerRow = staff.find((item) => item.role === 'owner')
  assert.ok(ownerRow)
  const id = ownerRow.id
  assert.equal((await request(`/staff/${id}`, { method: 'PATCH', ...admin, body: { status: 'suspended' } })).status, 403)
  assert.equal((await request(`/staff/${id}`, { method: 'PATCH', ...admin, body: { fullName: 'Taken over' } })).status, 403)
  assert.equal((await request(`/staff/${id}`, { method: 'PATCH', ...owner, body: { status: 'suspended' } })).status, 400)
  assert.equal((await request('/staff', owner)).status, 200)
})

test('searches with special characters do not crash', async () => {
  await setUp()
  const { owner } = ctx
  assert.equal((await request(`/doctors?search=${encodeURIComponent('(')}`, owner)).status, 200)
  assert.equal((await request(`/patients?search=${encodeURIComponent('[a+')}`, owner)).status, 200)
})

test('two withdrawals at once cannot push the balance below zero', async () => {
  await setUp()
  const { owner, desk, addPatient } = ctx
  const today = clinicToday('Africa/Cairo')
  const patientId = await addPatient('Balance', '+201000007740')
  assert.equal((await request(`/payments/balances/${patientId}/deposit`, { method: 'POST', ...desk, body: { amount: 100, method: 'cash', date: today } })).status, 201)
  const results = await Promise.all([1, 2, 3].map(() => request(`/payments/balances/${patientId}/withdraw`, { method: 'POST', ...owner, body: { amount: 100, method: 'cash', date: today } })))
  assert.equal(results.filter((item) => item.status === 201).length, 1)
  assert.equal((await request(`/payments/balances/${patientId}`, owner)).json.data.balance, 0)
})

test('two payments at once cannot overpay an invoice', async () => {
  await setUp()
  const { desk, addPatient } = ctx
  const today = clinicToday('Africa/Cairo')
  const patientId = await addPatient('Payer', '+201000007750')
  const invoice = (await request('/invoices', {
    method: 'POST',
    ...desk,
    body: { patientId, issuedOn: today, dueOn: today, items: [{ description: 'Visit', quantity: 1, unitPrice: 300 }] },
  })).json.data
  const results = await Promise.all([1, 2].map(() => request('/payments', { method: 'POST', ...desk, body: { invoiceId: invoice.id, amount: 300, method: 'cash', paidOn: today } })))
  assert.deepEqual(results.map((item) => item.status).sort(), [201, 409])
})

test('two bookings for the same slot at once: only one goes through', async () => {
  await setUp()
  const { desk, specialtyId, serviceId, otherDoctorId, addPatient } = ctx
  const date = addDays(clinicToday('Africa/Cairo'), 8)
  const [a, b] = [await addPatient('First', '+201000007760'), await addPatient('Second', '+201000007761')]
  const results = await Promise.all([a, b].map((patientId) => request('/appointments', {
    method: 'POST',
    ...desk,
    body: { patientId, doctorId: otherDoctorId, specialtyId, serviceId, date, startTime: '10:00' },
  })))
  assert.deepEqual(results.map((item) => item.status).sort(), [201, 409])
})

test('invoice numbers keep counting past 9999', async () => {
  await setUp()
  const { owner, desk, addPatient } = ctx
  const today = clinicToday('Africa/Cairo')
  const year = today.slice(0, 4)
  const patientId = await addPatient('Numbers', '+201000007770')
  await Invoice.create(['9999', '10000'].map((n) => ({
    clinicId: owner.clinicId, patientId, number: `INV-${year}-${n}`, issuedOn: today, dueOn: today, items: [{ description: 'Old', quantity: 1, unitPrice: 1 }],
  })))
  const next = await request('/invoices', {
    method: 'POST',
    ...desk,
    body: { patientId, issuedOn: today, dueOn: today, items: [{ description: 'New', quantity: 1, unitPrice: 50 }] },
  })
  assert.equal(next.status, 201)
  assert.equal(next.json.data.number, `INV-${year}-10001`)
})
