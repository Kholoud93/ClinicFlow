import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-tests$2')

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

// The clinic set up by the first test, used again by the second.
const shared = {}

test('a test booked from the site: no clinician picked, clinic hours, one visitor per test at a time', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner', email: 'owner@tests.test', phone: '+201000000980', password: 'password123' } })).json.data.token }
  const hours = Array.from({ length: 7 }, (_, day) => ({ day, enabled: day !== 5, start: '10:00', end: '14:00' }))
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Tests Clinic', slug: 'tests-clinic', type: 'general', phone: '+201000000981', email: 'clinic@tests.test', address: 'Street 9', city: 'Cairo', country: 'Egypt', workingHours: hours },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Psychiatry', department: 'general' } })).json.data.id
  const iq = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 60, name: 'IQ test', price: 1500, visitType: 'test' } })).json.data
  const visit = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Visit', price: 600 } })).json.data
  const doctor = await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Tester', specialtyId, email: 'tester@tests.test', phone: '+201000000982', serviceIds: [iq.id, visit.id], workingHours: hours, byArrival: true } })
  assert.equal(doctor.status, 201)
  Object.assign(shared, { owner, specialtyId, doctorId: doctor.json.data.id, visitId: visit.id })

  // 2027-01-04 is a Monday: the clinic's hours give four one-hour times.
  const slots = await request(`/public/clinics/tests-clinic/test-slots?serviceId=${iq.id}&date=2027-01-04`)
  assert.equal(slots.status, 200)
  assert.deepEqual(slots.json.data.map((slot) => slot.time), ['10:00', '11:00', '12:00', '13:00'])
  // A service that is not a test is refused.
  assert.equal((await request(`/public/clinics/tests-clinic/test-slots?serviceId=${visit.id}&date=2027-01-04`)).status, 404)

  const visitor = (phone, startTime) => ({ serviceId: iq.id, date: '2027-01-04', startTime, firstName: 'Visitor', lastName: 'Tested', phone, dateOfBirth: '1990-01-01', gender: 'female' })
  const booked = await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: visitor('+201000000983', '11:00') })
  assert.equal(booked.status, 201)
  assert.equal(booked.json.data.appointment.startTime, '11:00')
  assert.equal(booked.json.data.appointment.doctorId, doctor.json.data.id)
  assert.ok(booked.json.data.reference)
  // The clinician has no account here, so the owner is told about it.
  const notice = (await request('/notifications', owner)).json.data.find((item) => item.type === 'test-booked')
  assert.ok(notice)
  assert.equal(notice.serviceName, 'IQ test')
  assert.equal(notice.patientName, 'Visitor Tested')
  assert.equal(notice.visitTime, '11:00')

  // The same test at the same time is taken; other times stay open.
  assert.equal((await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: visitor('+201000000984', '11:00') })).status, 409)
  const after = (await request(`/public/clinics/tests-clinic/test-slots?serviceId=${iq.id}&date=2027-01-04`)).json.data
  assert.equal(after.find((slot) => slot.time === '11:00').available, false)
  // Outside the clinic's hours, and on its day off.
  assert.equal((await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: visitor('+201000000985', '13:30') })).status, 400)
  assert.equal((await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: { ...visitor('+201000000986', '11:00'), date: '2027-01-08' } })).status, 400)

  // Staff see it as a test visit at its own time.
  const list = (await request('/appointments?date=2027-01-04', owner)).json.data
  const saved = (Array.isArray(list) ? list : list.items).find((item) => item.id === booked.json.data.appointment.id)
  assert.equal(saved.visitType, 'test')
  assert.equal(saved.byArrival, false)
})

test('staff book a test without a clinician; a test told apart by its name counts too', async () => {
  const { owner, specialtyId, doctorId, visitId } = shared
  const conners = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Conners 4 Assessment', price: 1000 } })).json.data
  assert.equal((await request(`/doctors/${doctorId}`, { method: 'PATCH', ...owner, body: { serviceIds: [conners.id] } })).status, 200)
  // Named like a test, so the site offers it.
  assert.equal((await request(`/public/clinics/tests-clinic/test-slots?serviceId=${conners.id}&date=2027-01-04`)).status, 200)

  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Desk', lastName: 'Tested', phone: '+201000000987', dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id
  const booked = await request('/appointments', { method: 'POST', ...owner, body: { patientId, specialtyId, serviceId: conners.id, date: '2027-01-04', startTime: '12:00', status: 'confirmed' } })
  assert.equal(booked.status, 201)
  assert.equal(booked.json.data.doctorId, doctorId)
  assert.equal(booked.json.data.visitType, 'test')
  assert.equal(booked.json.data.status, 'confirmed')
  // A visit that is not a test still needs its clinician.
  assert.equal((await request('/appointments', { method: 'POST', ...owner, body: { patientId, specialtyId, serviceId: visitId, date: '2027-01-04', startTime: '13:00' } })).status, 404)

  // Taken off the site: gone from the site's list and refused from it, still booked by staff.
  assert.equal((await request(`/doctors/${doctorId}`, { method: 'PATCH', ...owner, body: { serviceIds: [conners.id, visitId] } })).status, 200)
  const hidden = await request(`/services/${visitId}`, { method: 'PATCH', ...owner, body: { onSite: false } })
  assert.equal(hidden.status, 200)
  assert.equal(hidden.json.data.onSite, false)
  const onSite = (await request('/public/clinics/tests-clinic/services')).json.data
  assert.equal(onSite.some((item) => item.id === visitId), false)
  assert.equal(onSite.some((item) => item.id === conners.id), true)
  const fromSite = await request('/public/clinics/tests-clinic/bookings', { method: 'POST', body: { doctorId, specialtyId, serviceId: visitId, date: '2027-01-04', startTime: '10:00', firstName: 'Off', lastName: 'Site', phone: '+201000000988', dateOfBirth: '1990-01-01', gender: 'male' } })
  assert.equal(fromSite.status, 404)
  assert.equal((await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: visitId, date: '2027-01-05', startTime: '13:00' } })).status, 201)

  // A test no clinician lists among their services is still booked, under one of its specialty.
  const iqId = (await request('/public/clinics/tests-clinic/services')).json.data.find((item) => item.name === 'IQ test').id
  const unlisted = await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: { serviceId: iqId, date: '2027-01-05', startTime: '10:00', firstName: 'Un', lastName: 'Listed', phone: '+201000000989', dateOfBirth: '1990-01-01', gender: 'female' } })
  assert.equal(unlisted.status, 201)
  assert.equal(unlisted.json.data.appointment.doctorId, doctorId)
})

test('a test is never filed under a clinician who called the day off', async () => {
  const { owner, specialtyId, doctorId } = shared
  const iqId = (await request('/public/clinics/tests-clinic/services')).json.data.find((item) => item.name === 'IQ test').id
  const day = '2027-01-06'
  const slots = async () => (await request(`/public/clinics/tests-clinic/test-slots?serviceId=${iqId}&date=${day}`)).json.data
  const visitor = (phone, startTime) => ({ serviceId: iqId, date: day, startTime, firstName: 'Off', lastName: 'Day', phone, dateOfBirth: '1990-01-01', gender: 'female' })

  // The only clinician of the test's specialty calls the day off: no times, and booking is refused.
  assert.equal((await request('/appointments/day-off', { method: 'POST', ...owner, body: { doctorId, date: day } })).status, 200)
  assert.deepEqual(await slots(), [])
  assert.equal((await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: visitor('+201000000990', '10:00') })).status, 409)

  // Another clinician of the specialty is in that day: the test is filed under them.
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '10:00', end: '14:00' }))
  const second = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Second', specialtyId, email: 'second@tests.test', phone: '+201000000991', serviceIds: [], workingHours: hours } })).json.data.id
  assert.equal((await slots()).length, 4)
  // Two visitors at the same moment, with different phones, don't hold each other up.
  const [a, b] = await Promise.all([
    request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: visitor('+201000000992', '10:00') }),
    request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: visitor('+201000000993', '11:00') }),
  ])
  assert.equal(a.status, 201, JSON.stringify(a.json))
  assert.equal(b.status, 201, JSON.stringify(b.json))
  assert.equal(a.json.data.appointment.doctorId, second)
  assert.equal(b.json.data.appointment.doctorId, second)

  // A phone typed in Arabic digits books, and matches the same file when typed in Latin digits later.
  const arabic = await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: { ...visitor('٠١٠٠٠٠٠٠٩٩٤', '12:00'), firstName: 'Arabic' } })
  assert.equal(arabic.status, 201, JSON.stringify(arabic.json))
  const latin = await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: { ...visitor('01000000994', '13:00'), firstName: 'Arabic' } })
  assert.equal(latin.status, 201, JSON.stringify(latin.json))
  const found = (await request('/patients?search=01000000994', owner)).json.data
  assert.equal((Array.isArray(found) ? found : found.items).length, 1)
  // A phone with no digits at all is refused up front.
  assert.equal((await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: visitor('no digits here', '12:00') })).status, 400)
})
