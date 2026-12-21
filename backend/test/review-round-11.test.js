import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round11$2')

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

test('dollar visits on the unbilled list and the patient\'s page, service revenue from visits done', async () => {
  const today = clinicToday('Africa/Cairo')
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Eleven Owner', email: 'owner@round11.test', phone: '+201000001100', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Eleven', slug: 'round-eleven', type: 'general', phone: '+201000001101', email: 'clinic@round11.test', address: 'Street 110', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const service = async (body) => (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 30, ...body } })).json.data.id
  const visitId = await service({ name: 'Visit', price: 400 })
  const usdId = await service({ name: 'Abroad', price: 100, currency: 'USD' })
  const laserId = await service({ name: 'Laser', price: 0, pricePerPulse: 10 })
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '00:00', end: '23:59' }))
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Eleven', lastName: 'Owner', specialtyId, email: 'owner@round11.test', phone: '+201000001102', serviceIds: [visitId, usdId, laserId], workingHours: hours } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'One', lastName: 'Eleven', phone: '+201000001110', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const book = async (serviceId, date, startTime, status = 'confirmed') => {
    const booked = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date, startTime, status } })
    assert.equal(booked.status, 201, JSON.stringify(booked.json))
    return booked.json.data
  }
  const setStatus = async (id, status) => assert.equal((await request(`/appointments/${id}/status`, { method: 'PATCH', ...owner, body: { status } })).status, 200)

  // A dollar session waiting to be billed is listed in dollars; once billed, the patient's page says dollars.
  const abroad = await book(usdId, today, '00:00', 'arrived')
  await setStatus(abroad.id, 'completed')
  const unbilled = (await request('/invoices/unbilled', { ...owner })).json.data
  assert.equal(unbilled.find((item) => item.appointmentId === abroad.id).currency, 'USD')
  assert.equal((await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: abroad.id } })).status, 201)
  const page = (await request(`/public/visits/${abroad.visitToken}`)).json.data
  assert.equal(page.bills[0].currency, 'USD')
  assert.equal(page.bills[0].total, 100)

  // Revenue counts visits done: not no-shows, not ones still to come; pulses at their price.
  const done = await book(visitId, today, '00:30', 'arrived')
  await setStatus(done.id, 'completed')
  const missed = await book(visitId, today, '01:00')
  await setStatus(missed.id, 'no-show')
  await book(visitId, addDays(today, 2), '10:00')
  const laser = await book(laserId, today, '01:30', 'arrived')
  await setStatus(laser.id, 'completed')
  assert.equal((await request(`/appointments/${laser.id}/pulses`, { method: 'PATCH', ...owner, body: { pulses: 30 } })).status, 200)
  const top = (await request('/reports/summary', { ...owner })).json.data.topServices
  const of = (id) => top.find((item) => item.id === id)
  assert.equal(of(visitId).revenue, 400)
  assert.equal(of(laserId).revenue, 300)
  assert.deepEqual([of(usdId).revenue, of(usdId).currency], [100, 'USD'])
})
