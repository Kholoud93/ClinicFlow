import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round6$2')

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

test('dollar claims, pulse visits billed by hand, archiving, and the appointment import', async () => {
  const today = clinicToday('Africa/Cairo')
  const soon = addDays(today, 3)
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Six Owner', email: 'owner@round6.test', phone: '+201000000600', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Six', slug: 'round-six', type: 'general', phone: '+201000000601', email: 'clinic@round6.test', address: 'Street 60', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Six Desk', email: 'desk@round6.test', phone: '+201000000602', role: 'receptionist', status: 'active', password: 'password123' } })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@round6.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const service = async (body) => {
    const created = await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, ...body } })
    assert.equal(created.status, 201, JSON.stringify(created.json))
    return created.json.data.id
  }
  const visitId = await service({ name: 'Visit', price: 400 })
  const usdId = await service({ name: 'Abroad', price: 100, currency: 'USD' })
  const laserId = await service({ name: 'Laser', price: 0, pricePerPulse: 10 })
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '00:00', end: '23:59' }))
  const doctor = async (body) => {
    const created = await request('/doctors', { method: 'POST', ...owner, body: { specialtyId, workingHours: hours, ...body } })
    assert.equal(created.status, 201, JSON.stringify(created.json))
    return created.json.data.id
  }
  // The owner is a clinician too, so dollar sessions can be booked with them.
  const ownerDoctor = await doctor({ firstName: 'Six', lastName: 'Owner', email: 'owner@round6.test', phone: '+201000000603', serviceIds: [visitId, usdId, laserId] })
  const arrival = await doctor({ firstName: 'Arrival', lastName: 'Doc', email: 'arrival@round6.test', phone: '+201000000604', serviceIds: [visitId], byArrival: true, workingHours: Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '09:00', end: '23:59' })) })
  const patient = async (firstName, phone, extra = {}) => (await request('/patients', { method: 'POST', ...owner, body: { firstName, lastName: 'Six', phone, dateOfBirth: '1990-01-01', gender: 'female', ...extra } })).json.data.id
  const payments = mongoose.connection.collection('payments')
  const appointments = mongoose.connection.collection('appointments')

  // An insurer paying a dollar claim pays in dollars.
  const contractId = (await request('/contracts', { method: 'POST', ...owner, body: { name: 'Abroad Co', kind: 'company', coveragePercent: 50 } })).json.data.id
  const member = await patient('Member', '+201000000605', { contractId })
  const usdVisit = await request('/appointments', { method: 'POST', ...owner, body: { patientId: member, doctorId: ownerDoctor, specialtyId, serviceId: usdId, date: today, startTime: '00:30', status: 'arrived', payer: 'contract' } })
  assert.equal(usdVisit.status, 201, JSON.stringify(usdVisit.json))
  assert.equal((await request(`/appointments/${usdVisit.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
  const usdBill = (await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: usdVisit.json.data.id } })).json.data
  assert.equal(usdBill.currency, 'USD')
  assert.equal((await request('/contracts/claims/pay', { method: 'POST', ...owner, body: { invoiceIds: [usdBill.id], paidOn: today } })).status, 200)
  const claimPayment = await payments.findOne({ invoiceId: new mongoose.Types.ObjectId(usdBill.id), method: 'contract' })
  assert.equal(claimPayment.currency, 'USD')

  // A pulse session billed by hand: not before its pulses are recorded.
  const laserPatient = await patient('Laser', '+201000000606')
  const laser = (await request('/appointments', { method: 'POST', ...owner, body: { patientId: laserPatient, doctorId: ownerDoctor, specialtyId, serviceId: laserId, date: today, startTime: '01:00', status: 'arrived' } })).json.data
  assert.equal((await request(`/appointments/${laser.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
  const byHand = (as) => request('/invoices', { method: 'POST', ...as, body: { patientId: laserPatient, appointmentId: laser.id, issuedOn: today, dueOn: today, items: [{ description: 'Laser', quantity: 1, unitPrice: 0 }] } })
  assert.equal((await byHand(desk)).status, 409)
  assert.equal((await byHand(owner)).status, 409)

  // The import: a called-off day is left out, and an arrival-order clinician's rows are booked for the day.
  const mona = await patient('Mona', '+201000000607')
  const sami = await patient('Sami', '+201000000608')
  assert.equal((await request('/appointments/day-off', { method: 'POST', ...owner, body: { doctorId: ownerDoctor, date: soon } })).status, 200)
  const rows = [
    { line: 2, sourceId: 'x:1', phone: '+201000000607', patientName: 'Mona Six', doctor: 'Six Owner', date: soon, startTime: '18:00', minutes: 30 },
    { line: 3, sourceId: 'x:2', phone: '+201000000608', patientName: 'Sami Six', doctor: 'Arrival Doc', date: soon, startTime: '14:30', minutes: 30 },
  ]
  const imported = await request('/appointments/import', { method: 'POST', ...owner, body: { rows, doctors: [{ name: 'Six Owner', doctorId: ownerDoctor, serviceId: visitId }, { name: 'Arrival Doc', doctorId: arrival, serviceId: visitId }] } })
  assert.equal(imported.status, 201, JSON.stringify(imported.json))
  assert.deepEqual(imported.json.data.rows.map((row) => row.status), ['day-off', 'created'])
  const saved = await appointments.findOne({ patientId: new mongoose.Types.ObjectId(sami), date: soon })
  assert.equal(saved.byArrival, true)
  assert.equal(saved.startTime, '09:00')
  assert.equal(await appointments.countDocuments({ patientId: new mongoose.Types.ObjectId(mona), date: soon }), 0)

  // Archiving cancels only visits still to come, by the clinic's clock: today's arrival-order
  // visit (its day still open) goes, one whose time has passed stays. Skipped near midnight.
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
  if (time > '02:00' && time < '22:30') {
    const leaving = await patient('Leaving', '+201000000609')
    const book = async (doctorId, startTime) => (await request('/appointments', { method: 'POST', ...owner, body: { patientId: leaving, doctorId, specialtyId, serviceId: visitId, date: today, startTime, status: 'confirmed' } })).json.data.id
    const passed = await book(ownerDoctor, '01:30')
    const later = await book(ownerDoctor, '23:00')
    const waiting = await book(arrival, '09:00')
    await appointments.updateOne({ _id: new mongoose.Types.ObjectId(passed) }, { $set: { status: 'completed' } })
    const open = await book(ownerDoctor, '00:00')
    const archived = await request(`/patients/${leaving}?mode=archive`, { method: 'DELETE', ...owner })
    assert.equal(archived.status, 200, JSON.stringify(archived.json))
    const status = async (id) => (await appointments.findOne({ _id: new mongoose.Types.ObjectId(id) })).status
    assert.equal(await status(open), 'confirmed')
    assert.equal(await status(later), 'cancelled')
    assert.equal(await status(waiting), 'cancelled')
  }
})
