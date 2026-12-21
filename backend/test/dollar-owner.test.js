import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-usd$2')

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


test('dollar sessions are the clinic owner’s own: no other clinician offers or books them', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner Psychiatrist', email: 'owner@usd.test', phone: '+201000000760', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مركز الدولار', slug: 'usd-clinic', type: 'mental-health', phone: '+201000000761', email: 'clinic@usd.test', address: 'Street 76', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'الطب النفسي', department: 'psychiatry' } })).json.data.id
  const usd = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Online abroad', durationMinutes: 30, price: 50, mode: 'online', currency: 'USD' } })).json.data.id
  const egp = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Follow-up', durationMinutes: 20, price: 400 } })).json.data.id

  // The owner's own profile takes the dollar service.
  const mine = await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Owner', lastName: 'Psych', specialtyId, email: 'owner@usd.test', phone: '+201000000762', serviceIds: [usd, egp] } })
  assert.equal(mine.status, 201)
  // Another doctor can't, on create or edit.
  const other = await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Other', lastName: 'Psych', specialtyId, email: 'other@usd.test', phone: '+201000000763', serviceIds: [usd] } })
  assert.equal(other.status, 400)
  assert.equal(other.json.message, 'Dollar sessions are for the clinic owner only')
  const otherId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Other', lastName: 'Psych', specialtyId, email: 'other@usd.test', phone: '+201000000763', serviceIds: [egp] } })).json.data.id
  assert.equal((await request(`/doctors/${otherId}`, { method: 'PATCH', ...owner, body: { serviceIds: [egp, usd] } })).status, 400)
  // Nor can a pound service the other doctor gives be turned into dollars.
  assert.equal((await request(`/services/${egp}`, { method: 'PATCH', ...owner, body: { currency: 'USD' } })).status, 400)
  // Editing the other doctor without touching services still works.
  assert.equal((await request(`/doctors/${otherId}`, { method: 'PATCH', ...owner, body: { bio: 'Sleep disorders' } })).status, 200)

  // The owner books a dollar session for themselves.
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Abroad', lastName: 'Patient', phone: '+201000000764', dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id
  const booked = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId: mine.json.data.id, specialtyId, serviceId: usd, date: '2027-09-05', startTime: '12:00' } })
  assert.equal(booked.status, 201, JSON.stringify(booked.json))
})
