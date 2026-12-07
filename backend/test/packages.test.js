import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-packages$2')

const { default: mongoose } = await import('mongoose')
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

const today = () => new Date().toISOString().slice(0, 10)

test('a general clinic sells a laser package; finishing a laser visit takes a session, other visits do not', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Aesthetic Owner', email: 'aesthetic@example.com', phone: '+201000000900', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مركز تجميل', slug: 'aesthetic-centre', type: 'general', phone: '+201000000901', email: 'centre@aesthetic.test', address: 'Street 90', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id

  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'الليزر', department: 'general' } })).json.data.id
  const service = async (name, price) => (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name, durationMinutes: 30, price } })).json.data.id
  const laser = await service('ليزر جسم كامل', 4500)
  const botox = await service('بوتوكس', 3500)
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Reem', lastName: 'Adel', specialtyId, email: 'reem@aesthetic.test', phone: '+201000000902', serviceIds: [laser, botox] } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'نهى', lastName: 'سمير', phone: '+201000000903', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id

  // Packages are open to general clinics, and tied to the services they cover.
  const foreign = await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: 'x', sessionCount: 2, price: 1, validityDays: 30, serviceIds: ['0123456789abcdef01234567'] } })
  assert.equal(foreign.status, 400)
  const created = await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: '6 جلسات ليزر', sessionCount: 6, price: 22000, validityDays: 365, serviceIds: [laser] } })
  assert.equal(created.status, 201)
  assert.deepEqual(created.json.data.serviceIds, [laser])

  const enrollment = await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId: created.json.data.id, patientId, purchasedOn: today() } })
  assert.equal(enrollment.status, 201)
  assert.ok(enrollment.json.data.invoiceId, 'the package is invoiced once, when sold')

  const visit = async (serviceId, startTime) => {
    const booked = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date: '2027-03-01', startTime, status: 'confirmed' } })
    assert.equal(booked.status, 201)
    const done = await request(`/appointments/${booked.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })
    assert.equal(done.status, 200)
    return done.json.data
  }

  const laserVisit = await visit(laser, '11:00')
  assert.equal(laserVisit.patientPackageId, enrollment.json.data.id)
  const botoxVisit = await visit(botox, '12:00')
  assert.equal(botoxVisit.patientPackageId, null)

  const enrollments = (await request(`/packages/enrollments?patientId=${patientId}`, owner)).json.data
  assert.equal(enrollments[0].sessionsUsed, 1)

  // The covered visit is not billed again; the botox visit is.
  const billLaser = await request('/invoices', { method: 'POST', ...owner, body: { patientId, appointmentId: laserVisit.id, issuedOn: today(), dueOn: today(), items: [{ description: 'ليزر', quantity: 1, unitPrice: 4500 }] } })
  assert.equal(billLaser.status, 409)
  const billBotox = await request('/invoices', { method: 'POST', ...owner, body: { patientId, appointmentId: botoxVisit.id, issuedOn: today(), dueOn: today(), items: [{ description: 'بوتوكس', quantity: 1, unitPrice: 3500 }] } })
  assert.equal(billBotox.status, 201)

  // Undoing the finish gives the session back.
  await request(`/appointments/${laserVisit.id}/status`, { method: 'PATCH', ...owner, body: { status: 'in-session' } })
  assert.equal((await request(`/packages/enrollments?patientId=${patientId}`, owner)).json.data[0].sessionsUsed, 0)
})
