import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-review-fixes$2')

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
  return { status: response.status, json: await response.json().catch(() => null) }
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

async function setUp() {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Review Owner', email: 'owner@review-fixes.test', phone: '+201000000700', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Review Clinic', slug: 'review-fixes', type: 'general', phone: '+201000000701', email: 'centre@review-fixes.test', address: 'Street 70', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    const created = await request('/staff', { method: 'POST', ...owner, body: { fullName: `Review ${role}`, email, phone, role, status: 'active', password: 'password123' } })
    assert.equal(created.status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const desk = await addStaff('receptionist', 'desk@review-fixes.test', '+201000000702')
  const doctor = await addStaff('doctor', 'doctor@review-fixes.test', '+201000000703')
  const accountant = await addStaff('accountant', 'money@review-fixes.test', '+201000000704')
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal medicine', department: 'general' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Check-up', durationMinutes: 30, price: 400 } })).json.data.id
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: {
      firstName: 'Hala',
      lastName: 'Fouad',
      specialtyId,
      email: 'doctor@review-fixes.test',
      phone: '+201000000705',
      serviceIds: [serviceId],
      workingHours: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' })),
    },
  })).json.data.id
  const addPatient = async (firstName, phone) => (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName, lastName: 'Test', phone, dateOfBirth: '1990-01-01', gender: 'female' },
  })).json.data.id
  return { owner, desk, doctor, accountant, specialtyId, serviceId, doctorId, addPatient }
}

test('access, booking and search fixes from the second review', async () => {
  const { owner, desk, doctor, accountant, specialtyId, serviceId, doctorId, addPatient } = await setUp()
  const today = clinicToday('Africa/Cairo')
  const tomorrow = addDays(today, 1)
  const yesterday = addDays(today, -1)

  // Online booking: a past time is refused and offers no slots; the reply never shows an existing file.
  const booking = (date, firstName) => request('/public/clinics/review-fixes/bookings', {
    method: 'POST',
    body: { specialtyId, doctorId, serviceId, date, startTime: '10:00', firstName, lastName: 'Online', phone: '+201000000710', dateOfBirth: '1992-02-02', gender: 'female' },
  })
  assert.equal((await booking(yesterday, 'Laila')).status, 400)
  const pastSlots = await request(`/public/clinics/review-fixes/slots?doctorId=${doctorId}&serviceId=${serviceId}&date=${yesterday}`)
  assert.equal(pastSlots.status, 200)
  assert.deepEqual(pastSlots.json.data, [])

  const existing = await addPatient('Laila', '+201000000710')
  const other = await booking(tomorrow, 'Omar')
  assert.equal(other.status, 201)
  assert.equal(other.json.data.patient.firstName, 'Omar')
  assert.equal(other.json.data.patient.dateOfBirth, undefined)
  assert.notEqual(other.json.data.appointment.patientId, existing, 'a different name on the same phone gets its own file')

  // Nobody can switch the owner off, and only the owner changes their own name.
  const staff = (await request('/staff', owner)).json.data
  const ownerRow = (staff.items ?? staff).find((item) => item.role === 'owner')
  assert.equal((await request(`/staff/${ownerRow.id}`, { method: 'PATCH', ...owner, body: { status: 'suspended' } })).status, 409)

  // A clinician writes notes only for patients on their care team.
  const stranger = await addPatient('Nour', '+201000000711')
  const note = { patientId: stranger, date: today, reason: 'Headache', diagnosis: 'Tension headache' }
  assert.equal((await request('/medical-records', { method: 'POST', ...doctor, body: note })).status, 404)
  const visit = await request('/appointments', { method: 'POST', ...owner, body: { patientId: stranger, doctorId, specialtyId, serviceId, date: tomorrow, startTime: '12:00', status: 'confirmed' } })
  assert.equal(visit.status, 201)
  assert.equal((await request('/medical-records', { method: 'POST', ...doctor, body: note })).status, 201)

  // Once the patient is in, reception can't edit the visit at all.
  assert.equal((await request(`/appointments/${visit.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'in-session' } })).status, 200)
  assert.equal((await request(`/appointments/${visit.json.data.id}`, { method: 'PATCH', ...desk, body: { notes: 'moved' } })).status, 403)

  // Seeing the finance pages and changing them are separate permissions.
  const expense = { category: 'supplies', description: 'Gloves', amount: 150, paidOn: today }
  assert.equal((await request('/finance/expenses', { method: 'POST', ...accountant, body: expense })).status, 201)
  assert.equal((await request('/clinics/current/permissions/accountant', { method: 'PUT', ...owner, body: { permissions: ['finance.view'] } })).status, 200)
  assert.equal((await request(`/finance/expenses?from=${today}&to=${today}`, accountant)).status, 200)
  assert.equal((await request('/finance/expenses', { method: 'POST', ...accountant, body: expense })).status, 403)

  // Search text is matched literally.
  assert.equal((await request('/doctors?search=(', owner)).status, 200)
})
