import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-arrival$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { arrivalNumbers, buildQueues } = await import('../src/modules/queue/queue.service.js')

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

test('a clinician who sees patients by arrival: bookings are for the day, many at once, filed at opening time', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner', email: 'owner@arrival.test', phone: '+201000000970', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Arrival Clinic', slug: 'arrival-clinic', type: 'general', phone: '+201000000971', email: 'clinic@arrival.test', address: 'Street 9', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal', department: 'general' } })).json.data.id
  const service = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Visit', price: 300 } })).json.data
  const hours = Array.from({ length: 7 }, (_, day) => ({ day, enabled: day !== 5, start: '10:00', end: '00:00' }))
  const doctor = await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Queue', specialtyId, email: 'queue@arrival.test', phone: '+201000000972', serviceIds: [service.id], workingHours: hours, byArrival: true } })
  assert.equal(doctor.status, 201)
  assert.equal(doctor.json.data.byArrival, true)
  const doctorId = doctor.json.data.id
  const patient = async (phone) => (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Patient', lastName: 'Arrival', phone, dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id

  // 2027-01-04 is a Monday.
  const slots = (await request(`/appointments/availability?doctorId=${doctorId}&date=2027-01-04&serviceId=${service.id}`, owner)).json.data
  assert.equal(slots.length, 1)
  assert.equal(slots[0].byArrival, true)
  assert.equal(slots[0].time, '10:00')

  const book = async (patientId, startTime) => request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: service.id, date: '2027-01-04', startTime, status: 'confirmed' } })
  const first = await book(await patient('+201000000973'), '10:00')
  const second = await book(await patient('+201000000974'), '15:30')
  assert.equal(first.status, 201)
  assert.equal(second.status, 201)
  assert.equal(second.json.data.byArrival, true)
  assert.equal(second.json.data.startTime, '10:00')

  // The day off stays closed.
  assert.equal((await book(await patient('+201000000975'), '10:00')).status, 201)
  const friday = await request('/appointments', { method: 'POST', ...owner, body: { patientId: await patient('+201000000976'), doctorId, specialtyId, serviceId: service.id, date: '2027-01-08', startTime: '10:00' } })
  assert.equal(friday.status, 400)

  // Switched back to hours: bookings need free slots again.
  assert.equal((await request(`/doctors/${doctorId}`, { method: 'PATCH', ...owner, body: { byArrival: false } })).status, 200)
  assert.equal((await book(await patient('+201000000977'), '10:00')).status, 409)
})

test('by arrival order, the front desk sees each patient numbered by when they reached the clinic', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner', email: 'owner2@arrival.test', phone: '+201000000980', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Numbers Clinic', slug: 'numbers-clinic', type: 'general', phone: '+201000000981', email: 'clinic@numbers.test', address: 'Street 9', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal', department: 'general' } })).json.data.id
  const service = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Visit', price: 300 } })).json.data
  const hours = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '10:00', end: '00:00' }))
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Numbers', specialtyId, email: 'numbers@arrival.test', phone: '+201000000982', serviceIds: [service.id], workingHours: hours, byArrival: true } })).json.data.id
  const visit = async (n) => {
    const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: `P${n}`, lastName: 'Numbers', phone: `+20100000099${n}`, dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id
    return (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: service.id, date: '2027-01-04', startTime: '10:00', status: 'confirmed' } })).json.data.id
  }
  const [a, b, c, d] = [await visit(1), await visit(2), await visit(3), await visit(4)]
  const status = async (id, next) => {
    assert.equal((await request(`/appointments/${id}/status`, { method: 'PATCH', ...owner, body: { status: next } })).status, 200)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  const board = async () => (await request(`/appointments/day?date=2027-01-04&doctorId=${doctorId}`, owner)).json.data.map((item) => [item.id, item.arrivalNumber])

  // Booked in order a, b, c, d; they arrive c, a, d. b is not here yet.
  await status(c, 'arrived')
  await status(a, 'arrived')
  await status(d, 'arrived')
  assert.deepEqual(await board(), [[c, 1], [a, 2], [d, 3], [b, null]])
  // Booked first but not here yet: told the number they would get if they came now.
  const bToken = (await request(`/appointments/${b}`, owner)).json.data.visitToken
  const bPage = (await request(`/public/visits/${bToken}`)).json.data
  assert.deepEqual([bPage.dayTurn.number, bPage.dayTurn.total, Boolean(bPage.dayTurn.arrived)], [4, 4, false])

  // Going in and coming out keeps the numbers; someone arriving later gets the next one.
  await status(c, 'in-session')
  await status(c, 'completed')
  await status(b, 'arrived')
  assert.deepEqual(await board(), [[c, 1], [a, 2], [d, 3], [b, 4]])
  // The same on the board of the whole clinic.
  const all = (await request('/appointments/day?date=2027-01-04', owner)).json.data
  assert.deepEqual(all.map((item) => item.arrivalNumber), [1, 2, 3, 4])

  // The patient's own page shows the number they will be called by.
  const token = (await request(`/appointments/${d}`, owner)).json.data.visitToken
  const page = (await request(`/public/visits/${token}`)).json.data
  assert.equal(page.dayTurn.number, 3)
  assert.equal(page.dayTurn.arrived, true)

  // Numbers never change once given: undoing a mistaken arrival takes that one
  // back, and removing a visit leaves a gap. Arriving again joins the end of the line.
  await status(a, 'confirmed')
  assert.deepEqual(await board(), [[c, 1], [d, 3], [b, 4], [a, null]])
  assert.equal((await request(`/appointments/${c}`, { method: 'DELETE', ...owner })).status, 200)
  assert.deepEqual(await board(), [[d, 3], [b, 4], [a, null]])
  await status(a, 'arrived')
  assert.deepEqual(await board(), [[d, 3], [b, 4], [a, 5]])
  // Three are here but numbers run to 5: the page counts from the last number given.
  const aToken = (await request(`/appointments/${a}`, owner)).json.data.visitToken
  const aTurn = (await request(`/public/visits/${aToken}`)).json.data.dayTurn
  assert.deepEqual([aTurn.number, aTurn.total], [5, 5])

  // The clinician's hours change after some bookings, so the day holds two opening
  // times: everyone still lines up by number.
  const later = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '11:00', end: '00:00' }))
  assert.equal((await request(`/doctors/${doctorId}`, { method: 'PATCH', ...owner, body: { workingHours: later } })).status, 200)
  const e = await visit(5)
  assert.equal((await request(`/appointments/${e}`, owner)).json.data.startTime, '11:00')
  await status(e, 'arrived')
  const f = await visit(6)
  assert.deepEqual(await board(), [[d, 3], [b, 4], [a, 5], [e, 6], [f, null]])
  // And the waiting line follows the numbers too.
  const waiting = (await request(`/appointments/day?date=2027-01-04&doctorId=${doctorId}`, owner)).json.data
    .filter((item) => item.status === 'arrived')
    .sort((x, y) => x.queue.ahead - y.queue.ahead)
    .map((item) => item.arrivalNumber)
  assert.deepEqual(waiting, [3, 4, 5, 6])

  // The last number taken back is not given again: the next arrival gets a new one.
  await status(e, 'confirmed')
  await status(f, 'arrived')
  assert.deepEqual(await board(), [[d, 3], [b, 4], [a, 5], [f, 7], [e, null]])
  // A patient cancelled after arriving no longer shows a number to call.
  assert.equal((await request(`/appointments/${d}/cancel`, { method: 'POST', ...owner, body: { scope: 'one' } })).status, 200)
  const shown = (await request(`/appointments/day?date=2027-01-04&doctorId=${doctorId}`, owner)).json.data.find((item) => item.id === d)
  assert.equal(shown.arrivalNumber, null)
})

test('patients who arrived before numbers were kept keep the number they were shown', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner', email: 'owner3@arrival.test', phone: '+201000000960', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Legacy Clinic', slug: 'legacy-clinic', type: 'general', phone: '+201000000961', email: 'clinic@legacy.test', address: 'Street 9', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal', department: 'general' } })).json.data.id
  const service = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, name: 'Visit', price: 300 } })).json.data
  const hours = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '10:00', end: '00:00' }))
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dr', lastName: 'Legacy', specialtyId, email: 'legacy@arrival.test', phone: '+201000000962', serviceIds: [service.id], workingHours: hours, byArrival: true } })).json.data.id
  const visit = async (n) => {
    const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: `L${n}`, lastName: 'Legacy', phone: `+20100000095${n}`, dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id
    return (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: service.id, date: '2027-01-05', startTime: '10:00', status: 'confirmed' } })).json.data.id
  }
  const status = async (id, next) => {
    assert.equal((await request(`/appointments/${id}/status`, { method: 'PATCH', ...owner, body: { status: next } })).status, 200)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  const board = async () => (await request(`/appointments/day?date=2027-01-05&doctorId=${doctorId}`, owner)).json.data.map((item) => [item.id, item.arrivalNumber])
  const [a, b, c] = [await visit(1), await visit(2), await visit(3)]
  await status(a, 'arrived')
  await status(b, 'arrived')
  await status(c, 'arrived')
  // As saved before this release: arrived, with no number kept.
  const ids = [a, b, c].map((id) => new mongoose.Types.ObjectId(id))
  await mongoose.connection.db.collection('appointments').updateMany({ _id: { $in: ids } }, { $set: { arrivalNumber: null } })
  assert.deepEqual(await board(), [[a, 1], [b, 2], [c, 3]])

  // A newcomer takes the next number; the first one going in keeps theirs, and so does everyone else.
  const d = await visit(4)
  await status(d, 'arrived')
  await status(a, 'in-session')
  assert.deepEqual(await board(), [[a, 1], [b, 2], [c, 3], [d, 4]])
  await status(b, 'in-session')
  await status(a, 'completed')
  assert.deepEqual(await board(), [[a, 1], [b, 2], [c, 3], [d, 4]])
})

test('the waiting line keeps arrival numbers in order beside visits with a set time', () => {
  const at = (time) => new Date(`2027-01-06T${time}:00`)
  const doctorId = 'd1'
  const visit = (id, fields) => ({ _id: id, doctorId, department: 'general', status: 'arrived', ...fields, endAt: new Date(fields.startAt.getTime() + 30 * 60_000) })
  const visits = [
    visit('a', { byArrival: true, arrivalNumber: 2, startAt: at('09:00'), arrivedAt: at('09:20') }),
    visit('b', { byArrival: true, arrivalNumber: 1, startAt: at('10:00'), arrivedAt: at('09:10') }),
    visit('t', { byArrival: false, startAt: at('09:30'), arrivedAt: at('09:05') }),
  ]
  const order = (list) => {
    const { positions } = buildQueues(list, at('09:30'), at('09:30'))
    return ['a', 'b', 't'].sort((x, y) => positions.get(x).ahead - positions.get(y).ahead)
  }
  // The same order whatever order the visits come in.
  for (const list of [visits, [...visits].reverse(), [visits[1], visits[2], visits[0]], [visits[2], visits[0], visits[1]]]) {
    assert.deepEqual(order(list), ['b', 'a', 't'])
  }
})

test('a visit without a kept number never takes one another patient holds', () => {
  const at = (minute) => new Date(`2027-01-06T09:${minute}:00`)
  const visit = (id, minute, arrivalNumber = null) => ({ _id: id, doctorId: 'd1', byArrival: true, arrivedAt: at(minute), arrivalNumber })
  const numbers = arrivalNumbers([visit('x', '00'), visit('a', '05', 1), visit('b', '10', 2), visit('c', '15', 3)])
  assert.deepEqual(['x', 'a', 'b', 'c'].map((id) => numbers.get(id)), [4, 1, 2, 3])
})

test('patients booked by arrival order stay in line all day, in the order they booked', () => {
  const at = (time) => new Date(`2027-01-06T${time}:00`)
  const visit = (id, createdAt) => ({ _id: id, doctorId: 'd1', department: 'general', status: 'confirmed', byArrival: true, startAt: at('10:00'), endAt: at('10:30'), createdAt: at(createdAt) })
  // Two hours after opening, long past the half hour a set time allows.
  const { positions } = buildQueues([visit('late', '08:00'), visit('early', '07:00')], at('12:00'), at('12:00'))
  assert.equal(positions.get('early').ahead, 0)
  assert.equal(positions.get('late').ahead, 1)
  assert.equal(positions.get('late').booked, true)
})
