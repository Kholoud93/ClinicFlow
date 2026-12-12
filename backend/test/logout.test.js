import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-logout$2')

const { default: mongoose } = await import('mongoose')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')

let server
let baseUrl

async function request(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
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

test('logging out ends that sign-in on the server; logging out everywhere ends them all', async () => {
  await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Logout User', email: 'logout-user@example.com', phone: '+201000000032', password: 'password123' },
  })
  const signIn = async () => (await request('/auth/login', { method: 'POST', body: { email: 'logout-user@example.com', password: 'password123' } })).json.data.token
  const laptop = await signIn()
  const phone = await signIn()
  assert.notEqual(laptop, phone)

  // Logging out of the laptop: its token is refused even if someone kept a copy, the phone stays in.
  assert.equal((await request('/auth/logout', { method: 'POST', token: laptop })).status, 200)
  assert.equal((await request('/auth/me', { token: laptop })).status, 401)
  assert.equal((await request('/auth/me', { token: phone })).status, 200)

  // Out of all devices: every sign-in until now ends, a new one works.
  const tablet = await signIn()
  assert.equal((await request('/auth/logout-all', { method: 'POST', token: phone })).status, 200)
  assert.equal((await request('/auth/me', { token: phone })).status, 401)
  assert.equal((await request('/auth/me', { token: tablet })).status, 401)
  await new Promise((resolve) => setTimeout(resolve, 1100))
  assert.equal((await request('/auth/me', { token: await signIn() })).status, 200)
})
