import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-service-import$2')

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

test('service import: old services under the chosen specialty, offered by the chosen clinicians, once only', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Service Owner', email: 'owner@services.test', phone: '+201000000850', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Services Clinic', slug: 'services-clinic', type: 'mental-health', phone: '+201000000851', email: 'clinic@services.test', address: 'Street 85', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const therapy = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Therapy', department: 'therapy' } })).json.data.id
  const psychiatry = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Psychiatry', department: 'psychiatry' } })).json.data.id
  const aya = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Aya', lastName: 'Ali', specialtyId: therapy, email: 'aya@services.test', phone: '+201000000852' } })).json.data.id
  const hamza = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Mohamed', lastName: 'Hamza', specialtyId: psychiatry, email: 'hamza@services.test', phone: '+201000000853' } })).json.data.id

  const services = [
    { name: 'CBT (Mrs-Aya )', specialtyId: therapy, durationMinutes: 60, price: 350, visitType: 'session', doctorIds: [aya, hamza] },
    { name: 'CBT (Mrs-Aya ) online session', specialtyId: therapy, durationMinutes: 60, price: 400, mode: 'online', visitType: 'session', doctorIds: [aya] },
    { name: 'DBT', specialtyId: therapy, durationMinutes: 60, price: 0, doctorIds: [] },
    { name: 'cbt (mrs-aya )', specialtyId: therapy, durationMinutes: 60, price: 350, doctorIds: [aya] },
  ]
  const check = await request('/services/import', { method: 'POST', ...owner, body: { services, dryRun: true } })
  assert.equal(check.status, 200)
  assert.deepEqual(check.json.data.rows.map((row) => row.status), ['ready', 'ready', 'ready', 'duplicate'])
  // A psychiatrist is not offered a therapy service.
  assert.equal(check.json.data.rows[0].doctors, 1)

  const run = await request('/services/import', { method: 'POST', ...owner, body: { services } })
  assert.equal(run.status, 201)
  assert.equal(run.json.data.created, 3)
  const again = await request('/services/import', { method: 'POST', ...owner, body: { services } })
  assert.equal(again.json.data.created, 0)
  assert.equal(again.json.data.duplicates, 4)

  const list = (await request('/services', owner)).json.data
  const online = list.find((item) => item.name === 'CBT (Mrs-Aya ) online session')
  assert.equal(online.mode, 'online')
  assert.equal(online.price, 400)
  const doctors = (await request('/doctors', owner)).json.data
  assert.equal(doctors.find((item) => item.id === aya).serviceIds.length, 2)
  assert.equal(doctors.find((item) => item.id === hamza).serviceIds.length, 0)
})

test('deleting a service that visits point at switches it off instead', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Delete Owner', email: 'owner@delete-services.test', phone: '+201000000860', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Delete Clinic', slug: 'delete-services-clinic', type: 'mental-health', phone: '+201000000861', email: 'clinic@delete-services.test', address: 'Street 86', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Psychiatry', department: 'psychiatry' } })).json.data.id
  const used = (await request('/services', { method: 'POST', ...owner, body: { name: 'Used', specialtyId, durationMinutes: 30, price: 500 } })).json.data.id
  const unused = (await request('/services', { method: 'POST', ...owner, body: { name: 'Unused', specialtyId, durationMinutes: 30, price: 500 } })).json.data.id
  await mongoose.connection.collection('appointments').insertOne({ clinicId: new mongoose.Types.ObjectId(owner.clinicId), serviceId: new mongoose.Types.ObjectId(used), status: 'completed' })

  const kept = await request(`/services/${used}`, { method: 'DELETE', ...owner })
  assert.equal(kept.status, 200)
  assert.equal(kept.json.data.deactivated, true)
  const removed = await request(`/services/${unused}`, { method: 'DELETE', ...owner })
  assert.equal(removed.status, 200)
  assert.equal(removed.json.data.deactivated, undefined)

  const list = (await request('/services', { ...owner })).json.data
  assert.deepEqual(list.map((item) => [item.name, item.active]), [['Used', false]])
})
