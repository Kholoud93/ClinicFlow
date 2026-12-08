import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-public-demo$2')

const { default: mongoose } = await import('mongoose')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { User } = await import('../src/modules/users/user.model.js')
const { Clinic } = await import('../src/modules/clinics/clinic.model.js')
const { hashPassword } = await import('../src/utils/password.js')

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

test('the public demo: built by the platform, one-click sign-ins, read-only where it matters', async () => {
  assert.deepEqual((await request('/demo/accounts')).json.data, { accounts: [], password: null })

  await User.create({ fullName: 'Platform', email: 'admin@public-demo.test', phone: '+201000000990', passwordHash: await hashPassword('password123'), accountStatus: 'active', isPlatformAdmin: true })
  const admin = { token: (await request('/auth/login', { method: 'POST', body: { email: 'admin@public-demo.test', password: 'password123' } })).json.data.token }

  const built = await request('/platform/demo', { method: 'POST', ...admin })
  assert.equal(built.status, 200)
  assert.equal(built.json.data.accounts.length, 3)
  const { accounts, password } = (await request('/demo/accounts')).json.data
  assert.deepEqual(accounts.map((item) => item.role), ['owner', 'doctor', 'receptionist'])
  assert.ok(password)

  const signIn = async (role) => {
    const { email } = accounts.find((item) => item.role === role)
    const data = (await request('/auth/login', { method: 'POST', body: { email, password } })).json.data
    return { token: data.token, clinicId: data.memberships[0].clinic.id }
  }
  const owner = await signIn('owner')
  const doctor = await signIn('doctor')
  const desk = await signIn('receptionist')
  assert.equal((await request('/appointments', doctor)).status, 200)
  // Its own name, never the sales-meeting demo's.
  const clinic = (await request('/clinics/current', owner)).json.data
  assert.match(clinic.name, /تجريبي/)
  assert.doesNotMatch(clinic.name, /الشفاء/)
  assert.ok((await request('/patients', desk)).json.data.length > 0)

  // The shared sign-ins and the clinic's staff and settings stay as they are.
  assert.equal((await request('/auth/change-password', { method: 'POST', ...owner, body: { currentPassword: password, newPassword: 'something-else-1' } })).status, 403)
  assert.equal((await request('/auth/me', { method: 'PATCH', ...owner, body: { fullName: 'Taken over' } })).status, 403)
  assert.equal((await request('/auth/two-factor/setup', { method: 'POST', ...owner })).status, 403)
  assert.equal((await request('/clinics/current', { method: 'PATCH', ...owner, body: { name: 'Mine now' } })).status, 403)
  assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Intruder', email: 'intruder@public-demo.test', phone: '+201000000991', role: 'admin', status: 'active', password: 'password1234' } })).status, 403)
  assert.equal((await request('/clinics', { method: 'POST', ...owner, body: { name: 'Side clinic', slug: 'side-clinic', type: 'general', phone: '+201000000992', email: 'side@public-demo.test', address: 'Street', city: 'Cairo', country: 'Egypt' } })).status, 403)
  assert.equal((await request('/auth/forgot-password', { method: 'POST', body: { email: accounts[0].email } })).status, 200)

  // Rebuilding starts clean; removing takes the sign-ins off the login page.
  assert.equal((await request('/platform/demo', { method: 'POST', ...admin })).status, 200)
  assert.equal(await Clinic.countDocuments({ slug: 'eyadix-try' }), 1)
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: accounts[0].email, password } })).status, 200)
  const removed = await request('/platform/demo', { method: 'DELETE', ...admin })
  assert.deepEqual(removed.json.data, { accounts: [], password: null })
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: accounts[0].email, password } })).status, 401)
  assert.equal(await Clinic.countDocuments({}), 0)
})
