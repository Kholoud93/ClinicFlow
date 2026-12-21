import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-logout$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { PushSubscription } = await import('../src/modules/push/push.model.js')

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

test('logging out ends that sign-in on the server; logging out everywhere ends them all', async () => {
  await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Logout User', email: 'logout-user@example.com', phone: '+201000000032', password: 'password123' },
  })
  const signIn = async () => (await request('/auth/login', { method: 'POST', body: { email: 'logout-user@example.com', password: 'password123' } })).json.data.token
  const laptop = await signIn()
  const phone = await signIn()
  assert.notEqual(laptop, phone)

  // Each device gets notices.
  const device = (name) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: 'a', auth: 'b' } })
  const devices = async () => (await PushSubscription.find().lean()).map((item) => item.endpoint.split('/').pop()).sort()
  for (const [token, name] of [[laptop, 'laptop'], [phone, 'phone']]) {
    assert.equal((await request('/push/subscriptions', { method: 'POST', token, body: device(name) })).status, 200)
  }

  // Logging out of the laptop: its token is refused even if someone kept a copy,
  // it stops getting notices, and the phone stays in.
  assert.equal((await request('/auth/logout', { method: 'POST', token: laptop, body: { endpoint: device('laptop').endpoint } })).status, 200)
  assert.equal((await request('/auth/me', { token: laptop })).status, 401)
  assert.equal((await request('/auth/me', { token: phone })).status, 200)
  assert.deepEqual(await devices(), ['phone'])

  // Out of all devices: every sign-in until now ends and no device gets notices;
  // signing in again right away works.
  const tablet = await signIn()
  assert.equal((await request('/push/subscriptions', { method: 'POST', token: tablet, body: device('tablet') })).status, 200)
  assert.equal((await request('/auth/logout-all', { method: 'POST', token: phone })).status, 200)
  assert.equal((await request('/auth/me', { token: phone })).status, 401)
  assert.equal((await request('/auth/me', { token: tablet })).status, 401)
  assert.deepEqual(await devices(), [])
  const again = await signIn()
  assert.equal((await request('/auth/me', { token: again })).status, 200)

  // A password change ends the other sign-ins at once, even one made the same second,
  // and their devices stop getting notices.
  const other = await signIn()
  assert.equal((await request('/push/subscriptions', { method: 'POST', token: other, body: device('other') })).status, 200)
  const changed = await request('/auth/change-password', { method: 'POST', token: again, body: { currentPassword: 'password123', newPassword: 'newpassword4' } })
  assert.equal(changed.status, 200)
  assert.equal((await request('/auth/me', { token: other })).status, 401)
  assert.equal((await request('/auth/me', { token: again })).status, 401)
  assert.equal((await request('/auth/me', { token: changed.json.data.token })).status, 200)
  assert.deepEqual(await devices(), [])
})
