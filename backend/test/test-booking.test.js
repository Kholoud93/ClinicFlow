import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-tests$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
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

test('a test filed under a clinician leaves their time free; dollar tests, times past midnight, one file per mobile', async () => {
  const { owner, specialtyId } = shared
  const iqId = (await request('/public/clinics/tests-clinic/services')).json.data.find((item) => item.name === 'IQ test').id
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '10:00', end: '14:00' }))
  const consult = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 60, name: 'Consultation', price: 500 } })).json.data
  const third = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Third', specialtyId, email: 'third@tests.test', phone: '+201000000970', serviceIds: [consult.id], workingHours: hours } })).json.data.id
  // Only Dr Third is in on this day, so the test is filed under them.
  const day = '2027-01-07'
  for (const doctor of (await request('/doctors', owner)).json.data.filter((item) => item.id !== third)) {
    assert.equal((await request('/appointments/day-off', { method: 'POST', ...owner, body: { doctorId: doctor.id, date: day } })).status, 200)
  }
  const visitor = (phone, startTime, extra = {}) => ({ serviceId: iqId, date: day, startTime, firstName: 'Mona', lastName: 'Filed', phone, dateOfBirth: '1990-01-01', gender: 'female', ...extra })
  const test10 = await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: visitor('+201000000971', '10:00') })
  assert.equal(test10.status, 201, JSON.stringify(test10.json))
  assert.equal(test10.json.data.appointment.doctorId, third)
  // Dr Third's own 10:00 is still free for a consultation.
  const slots = (await request(`/appointments/availability?doctorId=${third}&date=${day}&serviceId=${consult.id}`, owner)).json.data
  assert.equal(slots.find((slot) => slot.time === '10:00')?.available, true)
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Desk', lastName: 'Consult', phone: '+201000000972', dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id
  assert.equal((await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId: third, specialtyId, serviceId: consult.id, date: day, startTime: '10:00' } })).status, 201)

  // A test priced in dollars is never filed under a clinician who isn't the owner.
  const usd = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 60, name: 'Dollar test', price: 100, currency: 'USD', visitType: 'test' } })).json.data
  assert.equal((await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: { ...visitor('+201000000973', '11:00'), serviceId: usd.id } })).status, 400)

  // A clinician working past midnight: yesterday's 01:00 (stored as 25:00) has passed.
  const late = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '18:00', end: '02:00' }))
  const night = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Night', specialtyId, email: 'night@tests.test', phone: '+201000000974', serviceIds: [consult.id], workingHours: late } })).json.data.id
  const yesterday = addDays(clinicToday('Africa/Cairo'), -1)
  const past = await request('/public/clinics/tests-clinic/bookings', { method: 'POST', body: { doctorId: night, specialtyId, serviceId: consult.id, date: yesterday, startTime: '25:00', firstName: 'Late', lastName: 'Night', phone: '+201000000975', dateOfBirth: '1990-01-01', gender: 'male' } })
  assert.equal(past.status, 400, JSON.stringify(past.json))
  const nightSlots = (await request(`/public/clinics/tests-clinic/slots?doctorId=${night}&date=${yesterday}&serviceId=${consult.id}`)).json.data
  assert.equal(nightSlots.some((slot) => slot.time >= '24:00'), false)

  // The desk's file for 01001234567 is the one a booking typed as +20 100 123 4567 joins.
  assert.equal((await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Salma', lastName: 'One', phone: '01001234567', dateOfBirth: '1990-01-01', gender: 'female' } })).status, 201)
  const online = await request('/public/clinics/tests-clinic/test-bookings', { method: 'POST', body: visitor('+20 100 123 4567', '12:00', { firstName: 'Salma', lastName: 'One' }) })
  assert.equal(online.status, 201, JSON.stringify(online.json))
  const files = (await request('/patients?search=Salma', owner)).json.data
  assert.equal((Array.isArray(files) ? files : files.items).length, 1)
})

test('a visit booked on the site tells the desk and waits in the list to confirm', async () => {
  const { owner, specialtyId, doctorId } = shared
  const consult = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Site consult', price: 500 } })).json.data
  assert.equal((await request(`/doctors/${doctorId}`, { method: 'PATCH', ...owner, body: { serviceIds: [consult.id] } })).status, 200)
  const booked = await request('/public/clinics/tests-clinic/bookings', { method: 'POST', body: { doctorId, specialtyId, serviceId: consult.id, date: '2027-01-11', startTime: '10:00', firstName: 'Web', lastName: 'Booker', phone: '+201000000970', dateOfBirth: '1990-01-01', gender: 'female' } })
  assert.equal(booked.status, 201, JSON.stringify(booked.json))
  const id = booked.json.data.appointment.id

  // No front desk account here, so the owner hears of it.
  const notice = (await request('/notifications', owner)).json.data.find((item) => item.type === 'online-booked')
  assert.ok(notice)
  assert.equal(notice.patientName, 'Web Booker')
  assert.equal(notice.visitDate, '2027-01-11')

  const list = async () => (await request('/appointments/online-requests', owner)).json.data
  const row = (await list()).find((item) => item.id === id)
  assert.ok(row)
  assert.equal(row.patientPhone, '+201000000970')
  assert.equal(row.confirmationSentAt, null)

  const sent = await request(`/appointments/${id}/confirmation-sent`, { method: 'POST', ...owner })
  assert.equal(sent.status, 200)
  assert.ok((await list()).find((item) => item.id === id).confirmationSentAt)

  // Confirmed with the patient: off the list.
  assert.equal((await request(`/appointments/${id}/status`, { method: 'PATCH', ...owner, body: { status: 'confirmed' } })).status, 200)
  assert.equal((await list()).some((item) => item.id === id), false)
})

test('on the clinic site an Egyptian books the pound session and anyone else the dollar one', async () => {
  const { owner, specialtyId } = shared
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '10:00', end: '14:00' }))
  const pounds = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Online EGP', price: 1500 } })).json.data
  const dollars = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Online USD', price: 100, currency: 'USD' } })).json.data
  assert.equal(dollars.currency, 'USD')
  // Dollar sessions are the owner's own, so this is the owner's profile.
  const created = await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Online', specialtyId, email: 'owner@tests.test', phone: '+201000000961', serviceIds: [pounds.id, dollars.id], workingHours: hours } })
  assert.equal(created.status, 201, JSON.stringify(created.json))
  const doctorId = created.json.data.id
  const book = (serviceId, nationalityCode, nationality, phone, startTime) => request('/public/clinics/tests-clinic/bookings', {
    method: 'POST',
    body: { doctorId, specialtyId, serviceId, date: '2027-01-18', startTime, firstName: 'Nat', lastName: nationalityCode, phone, dateOfBirth: '1990-01-01', gender: 'male', nationality, nationalityCode },
  })
  assert.equal((await book(dollars.id, 'EG', 'مصري', '01000000960', '10:00')).status, 400)
  assert.equal((await book(pounds.id, 'SA', 'السعودية', '+966501234567', '10:00')).status, 400)
  const egyptian = await book(pounds.id, 'EG', 'مصري', '01000000960', '10:00')
  assert.equal(egyptian.status, 201, JSON.stringify(egyptian.json))
  const saudi = await book(dollars.id, 'SA', 'السعودية', '+966501234567', '11:00')
  assert.equal(saudi.status, 201, JSON.stringify(saudi.json))
  const files = (await request('/patients?search=Nat', owner)).json.data
  const nationalityOf = (lastName) => files.find((item) => item.lastName === lastName)?.nationality
  assert.equal(nationalityOf('EG'), 'مصري')
  assert.equal(nationalityOf('SA'), 'السعودية')
})

test('someone applies to join the team from the site with a CV; the owner reads it and the CV', async () => {
  const { owner } = shared
  const query = new URLSearchParams({ fullName: 'Applicant One', phone: '01000000950', email: 'applicant@tests.test', position: 'Psychologist', message: 'Two years in a hospital', fileName: 'cv.pdf' })
  const send = (body, type = 'application/pdf') => fetch(`${baseUrl}/public/clinics/tests-clinic/applications?${query}`, { method: 'POST', headers: { 'Content-Type': type }, body })
  // Not a real PDF, or no file at all: refused.
  assert.equal((await send('hello')).status, 400)
  assert.equal((await send(Buffer.from('%PDF-1.4 fake'), 'image/png')).status, 400)
  const sent = await send(Buffer.from('%PDF-1.4\n% a small CV\n'))
  assert.equal(sent.status, 201)

  // Signed out: nothing to read.
  assert.equal((await request('/job-applications', { clinicId: owner.clinicId })).status, 401)
  const list = await request('/job-applications', owner)
  assert.equal(list.status, 200)
  const item = list.json.data.find((row) => row.fullName === 'Applicant One')
  assert.ok(item)
  assert.equal(item.status, 'new')
  assert.equal(item.position, 'Psychologist')
  assert.equal('data' in item, false)

  const cv = await fetch(`${baseUrl}/job-applications/${item.id}/cv`, { headers: { Authorization: `Bearer ${owner.token}`, 'X-Clinic-Id': owner.clinicId } })
  assert.equal(cv.status, 200)
  assert.equal(cv.headers.get('content-type'), 'application/pdf')
  assert.match(await cv.text(), /^%PDF-/)

  assert.equal((await request(`/job-applications/${item.id}/status`, { method: 'PATCH', ...owner, body: { status: 'contacted' } })).json.data.status, 'contacted')
  assert.equal((await request(`/job-applications/${item.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request('/job-applications', owner)).json.data.some((row) => row.id === item.id), false)
})
