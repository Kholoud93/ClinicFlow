import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-photos$2')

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

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

test('profile photos: each member sets their own, it is public, and their clinician profile shows it', async () => {
  const register = await request('/auth/register', { method: 'POST', body: { fullName: 'Dr Owner', email: 'owner@photo.test', phone: '+201000000990', password: 'password123' } })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Photo Clinic', slug: 'photo-clinic', type: 'general', phone: '+201000000991', email: 'clinic@photo.test', address: 'Street 1', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Mona Doc', email: 'mona@photo.test', phone: '+201000000992', role: 'doctor', status: 'active', password: 'password123' } })).status, 201)
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Mona', lastName: 'Doc', specialtyId, email: 'mona@photo.test', phone: '+201000000992', serviceIds: [] } })).json.data.id
  const mona = { token: (await request('/auth/login', { method: 'POST', body: { email: 'mona@photo.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  // Signing in links her clinician profile to her account.
  assert.equal((await request('/doctors/me', mona)).status, 200)

  assert.equal((await request('/auth/me/photo', { method: 'PUT', ...mona, body: { dataUrl: 'data:image/png;base64,AAAA' } })).status, 400)
  const saved = await request('/auth/me/photo', { method: 'PUT', ...mona, body: { dataUrl: PNG } })
  assert.equal(saved.status, 200)
  const photo = saved.json.data.user.photo
  assert.match(photo, /\/public\/photos\/[a-f\d]{24}\?v=\d+$/)
  assert.equal((await request('/auth/me', mona)).json.data.user.photo, photo)

  // Anyone can load it (the booking page shows it), with no sign-in.
  const userId = /photos\/([a-f\d]{24})/.exec(photo)[1]
  const image = await fetch(`${baseUrl}/public/photos/${userId}`)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/png')
  assert.equal((await fetch(`${baseUrl}/public/photos/not-an-id`)).status, 404)

  // The clinician profile carries it.
  assert.equal((await request(`/doctors/${doctorId}`, owner)).json.data.photo, photo)

  // Removed: gone everywhere.
  const removed = await request('/auth/me/photo', { method: 'DELETE', ...mona })
  assert.equal(removed.json.data.user.photo, '')
  assert.equal((await request(`/doctors/${doctorId}`, owner)).json.data.photo, '')
  assert.equal((await fetch(`${baseUrl}/public/photos/${userId}`)).status, 404)
})
