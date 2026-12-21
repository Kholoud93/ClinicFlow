import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-public-demo$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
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
  // The platform overview counts demo sign-ins per day and account, and nothing about who signed in.
  const visits = (await request('/platform/stats', admin)).json.data.demoVisits
  assert.equal(visits.today, 3)
  assert.equal(visits.month, 3)
  assert.deepEqual(visits.roles, { owner: 1, doctor: 1, receptionist: 1 })
  assert.ok(visits.lastAt)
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
  // One visitor can't sign every other visitor out of the shared account.
  assert.equal((await request('/auth/logout-all', { method: 'POST', ...owner })).status, 403)
  // One visitor's phone must not get the notices of everyone else using the demo.
  assert.equal((await request('/push/subscriptions', { method: 'POST', ...owner, body: { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'a', auth: 'b' } } })).status, 403)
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

test('the demo name and emails are reserved, and only the marked demo clinic is ever removed', async () => {
  const admin = { token: (await request('/auth/login', { method: 'POST', body: { email: 'admin@public-demo.test', password: 'password123' } })).json.data.token }
  const [ownerAccount, doctorAccount] = (await import('../src/modules/demo/public-demo.js')).PUBLIC_DEMO.accounts

  // Nobody else can sign up with a demo email or open a clinic under the demo's name.
  assert.equal((await request('/auth/register', { method: 'POST', body: { fullName: 'Squatter', email: ownerAccount.email, phone: '+201000000993', password: 'password1234' } })).status, 409)
  const registered = await request('/auth/register', { method: 'POST', body: { fullName: 'Real owner', email: 'real@public-demo.test', phone: '+201000000994', password: 'password1234' } })
  const real = { token: registered.json.data.token }
  const clinicBody = { name: 'Real clinic', type: 'general', phone: '+201000000995', email: 'clinic@public-demo.test', address: 'Street', city: 'Cairo', country: 'Egypt' }
  assert.equal((await request('/clinics', { method: 'POST', ...real, body: { ...clinicBody, slug: 'eyadix-try' } })).status, 409)
  const created = await request('/clinics', { method: 'POST', ...real, body: { ...clinicBody, slug: 'real-clinic' } })
  assert.equal(created.status, 201)
  const realClinic = { ...real, clinicId: created.json.data.clinic.id }
  assert.equal((await request('/staff', { method: 'POST', ...realClinic, body: { fullName: 'Borrowed', email: doctorAccount.email, phone: '+201000000996', role: 'doctor', status: 'active', password: 'password1234' } })).status, 409)
  assert.equal((await request(`/platform/clinics/${realClinic.clinicId}`, { method: 'PATCH', ...admin, body: { slug: 'eyadix-try' } })).status, 409)

  // A real clinic that holds the demo's old name, from before it was reserved, is left alone.
  await Clinic.updateOne({ _id: realClinic.clinicId }, { slug: 'eyadix-try' })
  assert.deepEqual((await request('/demo/accounts')).json.data, { accounts: [], password: null })
  assert.equal((await request('/platform/demo', { method: 'DELETE', ...admin })).status, 200)
  assert.equal(await Clinic.countDocuments({ _id: realClinic.clinicId }), 1)
  await Clinic.updateOne({ _id: realClinic.clinicId }, { slug: 'real-clinic' })

  // Built while another change runs, the second is refused rather than handed the first one's result.
  const building = request('/platform/demo', { method: 'POST', ...admin })
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal((await request('/platform/demo', { method: 'DELETE', ...admin })).status, 409)
  assert.equal((await building).status, 200)
  assert.equal(await Clinic.countDocuments({ isPublicDemo: true }), 1)

  // The shared sign-ins can't answer another clinic's invitation or turn off the waiting-room screen.
  const { password } = (await request('/demo/accounts')).json.data
  const login = (await request('/auth/login', { method: 'POST', body: { email: ownerAccount.email, password } })).json.data
  const demoOwner = { token: login.token, clinicId: login.memberships[0].clinic.id }
  assert.deepEqual(login.invitations ?? [], [])
  assert.equal((await request('/auth/invitations/000000000000000000000000/decline', { method: 'POST', ...demoOwner })).status, 403)
  assert.equal((await request('/clinics/current/queue-display', { method: 'DELETE', ...demoOwner })).status, 403)

  assert.equal((await request('/platform/demo', { method: 'DELETE', ...admin })).status, 200)
  assert.equal(await Clinic.countDocuments({}), 1)
})

test('a demo built before the demo mark is recognised by its owner and marked', async () => {
  const { markLegacyPublicDemo, PUBLIC_DEMO } = await import('../src/modules/demo/public-demo.js')
  const { Membership } = await import('../src/modules/memberships/membership.model.js')
  const owner = await User.create({ fullName: 'Demo owner', email: PUBLIC_DEMO.accounts[0].email, phone: '+201000000997', passwordHash: await hashPassword(PUBLIC_DEMO.password), accountStatus: 'active' })
  const legacy = await Clinic.create({ name: 'Old demo', slug: PUBLIC_DEMO.slug, phone: '+201000000998', email: 'old@public-demo.test', address: 'Street', city: 'Cairo', country: 'Egypt' })
  await Membership.create({ userId: owner._id, clinicId: legacy._id, role: 'owner', status: 'active' })
  assert.equal(await markLegacyPublicDemo(), true)
  assert.equal((await Clinic.findById(legacy._id)).isPublicDemo, true)
  assert.equal((await request('/demo/accounts')).json.data.accounts.length, 3)
  const admin = { token: (await request('/auth/login', { method: 'POST', body: { email: 'admin@public-demo.test', password: 'password123' } })).json.data.token }
  assert.equal((await request('/platform/demo', { method: 'DELETE', ...admin })).status, 200)
  assert.equal(await Clinic.countDocuments({ _id: legacy._id }), 0)
})
