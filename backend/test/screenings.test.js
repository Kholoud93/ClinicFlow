import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-screenings$2')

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

test('site tests: sent with a booking, kept on the file, read only by the care team', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Tests Owner', email: 'owner@tests.test', phone: '+201000000860', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Tests Clinic', slug: 'tests-clinic', type: 'mental-health', phone: '+201000000861', email: 'clinic@tests.test', address: 'Street 86', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Psychiatry', department: 'psychiatry' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Consultation', price: 500 } })).json.data.id
  const allWeek = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' }))
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Mohamed', lastName: 'Hamza', specialtyId, email: 'hamza@tests.test', phone: '+201000000862', serviceIds: [serviceId], workingHours: allWeek } })).json.data.id

  const date = addDays(clinicToday('Africa/Cairo'), 2)
  const answers = [2, 2, 1, 2, 1, 2, 1, 1, 1]
  const book = (startTime, screening) => request('/public/clinics/tests-clinic/bookings', {
    method: 'POST',
    body: { specialtyId, doctorId, serviceId, date, startTime, firstName: 'Nour', lastName: 'Site', phone: '+201000000863', dateOfBirth: '1995-03-03', gender: 'female', screening },
  })
  const booked = await book('10:00', {
    test: 'depression',
    instrument: 'PHQ-9',
    title: 'اختبار الاكتئاب',
    // A changed score on the page does not count: the server scores it.
    score: 0,
    max: 27,
    band: 'أعراض متوسطة',
    level: 2,
    answers,
    items: answers.map((value, index) => ({ question: `Q${index + 1}`, answer: String(value) })),
  })
  assert.equal(booked.status, 201)
  assert.equal(booked.json.data.screening, undefined)
  // A booking without a test is unchanged.
  assert.equal((await book('11:00')).status, 201)

  const patientId = (await request('/patients?search=01000000863', owner)).json.data[0].id
  const list = await request(`/screenings?patientId=${patientId}`, owner)
  assert.equal(list.status, 200)
  assert.equal(list.json.data.length, 1)
  const [kept] = list.json.data
  assert.equal(kept.score, 13)
  assert.equal(kept.flagged, true)
  assert.equal(kept.appointmentId, booked.json.data.appointment.id)
  assert.equal(kept.items.length, 9)
  // It also joins the PHQ-9 history.
  const measures = (await request(`/measures?patientId=${patientId}`, owner)).json.data
  assert.equal(measures.length, 1)
  assert.equal(measures[0].measure, 'phq9')
  assert.equal(measures[0].safetyAnswer, 1)

  // Reception does not read clinical answers.
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Desk', email: 'desk@tests.test', phone: '+201000000864', role: 'receptionist', status: 'active', password: 'password123' } })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@tests.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  assert.equal((await request(`/screenings?patientId=${patientId}`, desk)).status, 403)
})
