import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-platform-admin$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { User } = await import('../src/modules/users/user.model.js')
const { Clinic } = await import('../src/modules/clinics/clinic.model.js')
const { hashPassword } = await import('../src/utils/password.js')
const { createSpecialties } = await import('../src/modules/platform/platform.service.js')

let server
let baseUrl

async function request(path, { method = 'GET', token, clinicId, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (clinicId) headers['X-Clinic-Id'] = clinicId
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  return { status: response.status, json: await response.json().catch(() => null), response }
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

const hours = Array.from({ length: 7 }, (_, day) => ({ day, enabled: day < 5, start: '09:00', end: '17:00' }))
// A 1×1 PNG.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

test('platform admin: complex clinics, renewals, notes, owner password, logo and the action log', async () => {
  await User.create({
    fullName: 'Platform Admin',
    email: 'admin@platform.test',
    phone: '01000000000',
    passwordHash: await hashPassword('password123'),
    accountStatus: 'active',
    isPlatformAdmin: true,
  })
  const token = (await request('/auth/login', { method: 'POST', body: { email: 'admin@platform.test', password: 'password123' } })).json.data.token

  const created = await request('/platform/clinics', {
    method: 'POST',
    token,
    body: {
      name: 'Nile Medical Complex',
      slug: 'nile-complex',
      type: 'general',
      structure: 'complex',
      phone: '0225550000',
      email: 'info@nile.test',
      country: 'Egypt',
      city: 'Cairo',
      address: 'Tahrir Street',
      specialties: [
        { name: 'Pediatrics', department: 'general' },
        { name: 'Dermatology', department: 'general' },
        { name: 'Dentistry', department: 'general' },
      ],
      owner: { fullName: 'Nile Owner', email: 'owner@nile.test', phone: '01011112222', password: 'password123' },
      plan: 'yearly',
      annualFee: 5000,
      subscriptionStatus: 'trial',
      status: 'trial',
      workingHours: hours,
    },
  })
  assert.equal(created.status, 201)
  const clinicId = created.json.data.clinic.id
  assert.equal(created.json.data.clinic.structure, 'complex')
  assert.equal(created.json.data.specialties.length, 3)

  // Renewing a trial: one year from today, the subscription and the clinic turn active, the payment is kept.
  const renewed = await request(`/platform/clinics/${clinicId}/renew`, { method: 'POST', token, body: { note: 'cash' } })
  assert.equal(renewed.status, 200)
  const firstEnd = new Date(renewed.json.data.subscriptionEndsAt)
  assert.ok(Math.abs(firstEnd - Date.now() - 365 * 86400000) < 2 * 86400000)
  // A second renewal adds on to the current end, not to today.
  const again = await request(`/platform/clinics/${clinicId}/renew`, { method: 'POST', token, body: { amount: 4500 } })
  assert.equal(new Date(again.json.data.subscriptionEndsAt).getUTCFullYear(), firstEnd.getUTCFullYear() + 1)

  assert.equal((await request(`/platform/clinics/${clinicId}/notes`, { method: 'PUT', token, body: { notes: '10% off agreed' } })).status, 200)

  const details = await request(`/platform/clinics/${clinicId}`, { token })
  assert.equal(details.json.data.clinic.status, 'active')
  assert.equal(details.json.data.clinic.subscriptionStatus, 'active')
  assert.equal(details.json.data.adminNotes, '10% off agreed')
  assert.equal(details.json.data.clinic.adminNotes, undefined)
  assert.deepEqual(details.json.data.payments.map((item) => item.amount), [4500, 5000])
  assert.equal(details.json.data.usage.staff, 1)

  // The owner never sees the platform's notes or payments.
  const ownerLogin = await request('/auth/login', { method: 'POST', body: { email: 'owner@nile.test', password: 'password123' } })
  const ownerToken = ownerLogin.json.data.token
  const ownClinic = await request('/clinics/current', { token: ownerToken, clinicId })
  assert.equal(JSON.stringify(ownClinic.json ?? {}).includes('10% off'), false)
  assert.equal((await request(`/platform/clinics/${clinicId}/renew`, { method: 'POST', token: ownerToken, body: {} })).status, 403)

  // Resetting the owner's password signs out the old session and the new password works.
  assert.equal((await request(`/platform/clinics/${clinicId}/owner-password`, { method: 'POST', token, body: { password: 'short' } })).status, 400)
  await new Promise((resolve) => setTimeout(resolve, 1100))
  assert.equal((await request(`/platform/clinics/${clinicId}/owner-password`, { method: 'POST', token, body: { password: 'brand-new-pass' } })).status, 200)
  assert.equal((await request('/auth/me', { token: ownerToken })).status, 401)
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: 'owner@nile.test', password: 'brand-new-pass' } })).status, 200)

  // The owner's sign-in email can be changed; a taken one is refused, and the old one no longer signs in.
  assert.equal((await request(`/platform/clinics/${clinicId}/owner-email`, { method: 'POST', token, body: { email: 'not-an-email' } })).status, 400)
  assert.equal((await request(`/platform/clinics/${clinicId}/owner-email`, { method: 'POST', token, body: { email: 'admin@platform.test' } })).status, 409)
  const changed = await request(`/platform/clinics/${clinicId}/owner-email`, { method: 'POST', token, body: { email: 'New.Owner@Nile.test' } })
  assert.equal(changed.status, 200, JSON.stringify(changed.json))
  assert.equal(changed.json.data.email, 'new.owner@nile.test')
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: 'owner@nile.test', password: 'brand-new-pass' } })).status, 401)
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: 'new.owner@nile.test', password: 'brand-new-pass' } })).status, 200)
  assert.equal((await request(`/platform/clinics/${clinicId}`, { token })).json.data.owner.email, 'new.owner@nile.test')

  // Logo: only real images; served publicly with a cross-origin policy the web app can load.
  assert.equal((await request(`/platform/clinics/${clinicId}/logo`, { method: 'PUT', token, body: { dataUrl: 'data:image/png;base64,aGVsbG8=' } })).status, 400)
  const logo = await request(`/platform/clinics/${clinicId}/logo`, { method: 'PUT', token, body: { dataUrl: PNG } })
  assert.equal(logo.status, 200)
  assert.match(logo.json.data.logo, new RegExp(`/api/v1/public/logos/${clinicId}\\?v=`))
  const image = await fetch(`${baseUrl}/public/logos/${clinicId}`)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/png')
  assert.equal(image.headers.get('cross-origin-resource-policy'), 'cross-origin')
  assert.equal((await request(`/platform/clinics/${clinicId}/logo`, { method: 'DELETE', token })).status, 200)
  assert.equal((await fetch(`${baseUrl}/public/logos/${clinicId}`)).status, 404)

  // Lists: the expiring filter and the overview's to-do lists.
  await Clinic.updateOne({ _id: clinicId }, { subscriptionEndsAt: new Date(Date.now() + 5 * 86400000) })
  const expiring = await request('/platform/clinics?due=expiring', { token })
  assert.deepEqual(expiring.json.data.map((item) => item.id), [clinicId])
  assert.equal(expiring.json.data[0].patients, 0)
  await Clinic.collection.updateOne({ _id: new mongoose.Types.ObjectId(clinicId) }, { $set: { createdAt: new Date(Date.now() - 30 * 86400000) } })
  const dormant = await request('/platform/clinics?due=dormant', { token })
  assert.deepEqual(dormant.json.data.map((item) => item.id), [clinicId])
  const stats = await request('/platform/stats', { token })
  assert.equal(stats.json.data.renewals[0].id, clinicId)
  assert.equal(stats.json.data.dormant[0].id, clinicId)
  assert.equal(stats.json.data.income.length, 6)
  assert.equal(stats.json.data.income.at(-1).total, 9500)

  const log = await request('/platform/logs', { token })
  const actions = log.json.data.map((item) => item.action)
  for (const action of ['clinic.create', 'clinic.renew', 'clinic.notes', 'owner.password', 'clinic.logo']) {
    assert.ok(actions.includes(action), action)
  }
  assert.equal(log.json.data[0].actorName, 'Platform Admin')
})

test('platform admin: discounts, partial payments, collections and fixing a wrong entry', async () => {
  const token = (await request('/auth/login', { method: 'POST', body: { email: 'admin@platform.test', password: 'password123' } })).json.data.token
  const create = (slug, discount) => request('/platform/clinics', {
    method: 'POST',
    token,
    body: {
      name: `Clinic ${slug}`,
      slug,
      type: 'general',
      phone: '0225550000',
      email: `info@${slug}.test`,
      country: 'Egypt',
      city: 'Cairo',
      address: 'Tahrir Street',
      specialties: [{ name: 'Pediatrics', department: 'general' }],
      owner: { fullName: 'Owner', email: `owner@${slug}.test`, phone: '01011112222', password: 'password123' },
      plan: 'yearly',
      annualFee: 6000,
      subscriptionDiscount: discount,
      workingHours: hours,
    },
  })
  const firstYear = (await create('first-price', { mode: 'first-price', firstPrice: 4500 })).json.data.clinic.id
  const everyYear = (await create('every-ten', { mode: 'every-percent', percent: 10 })).json.data.clinic.id
  const firstPercent = (await create('first-half', { mode: 'first-percent', percent: 50 })).json.data.clinic.id
  const details = async (id) => (await request(`/platform/clinics/${id}`, { token })).json.data

  // The first year costs the agreed price, the second the list fee.
  let data = await details(firstYear)
  assert.deepEqual(data.discount, { mode: 'first-price', percent: 0, firstPrice: 4500 })
  assert.equal(data.nextPrice, 4500)
  // Paid 3000 of 4500 now.
  assert.equal((await request(`/platform/clinics/${firstYear}/renew`, { method: 'POST', token, body: { amount: 3000 } })).status, 200)
  data = await details(firstYear)
  assert.deepEqual(data.balance, { due: 4500, paid: 3000, outstanding: 1500, credit: 0 })
  assert.equal(data.nextPrice, 6000)
  assert.equal(data.payments[0].amountDue, 4500)

  // Every year 10% off; first year only 50% off.
  assert.equal((await details(everyYear)).nextPrice, 5400)
  await request(`/platform/clinics/${everyYear}/renew`, { method: 'POST', token, body: {} })
  assert.equal((await details(everyYear)).nextPrice, 5400)
  assert.equal((await details(firstPercent)).nextPrice, 3000)
  await request(`/platform/clinics/${firstPercent}/renew`, { method: 'POST', token, body: {} })
  assert.equal((await details(firstPercent)).nextPrice, 6000)

  // Collecting the rest later.
  assert.equal((await request(`/platform/clinics/${firstYear}/collections`, { method: 'POST', token, body: { amount: 0 } })).status, 400)
  assert.equal((await request(`/platform/clinics/${firstYear}/collections`, { method: 'POST', token, body: { amount: 10, method: 'cheque' } })).status, 400)
  const collected = await request(`/platform/clinics/${firstYear}/collections`, { method: 'POST', token, body: { amount: 1000, method: 'vodafone-cash' } })
  assert.equal(collected.status, 201)
  assert.equal(collected.json.data.outstanding, 500)

  // The collections page: who owes what, and what came in.
  const overview = (await request('/platform/collections', { token })).json.data
  assert.equal(overview.clinics[0].id, firstYear)
  assert.equal(overview.clinics[0].outstanding, 500)
  // The first clinic paid 4500 of its 5000 second year above.
  assert.equal(overview.totals.outstanding, 1000)
  assert.equal(overview.totals.owing, 2)
  assert.equal(overview.totals.receivedThisMonth, 3000 + 1000 + 5400 + 3000 + 9500)

  // Fixing a wrong renewal: the amounts and the end date (which moves the subscription's end too).
  data = await details(firstYear)
  const renewal = data.payments.find((item) => item.kind === 'renewal')
  const fixed = await request(`/platform/clinics/${firstYear}/payments/${renewal.id}`, { method: 'PATCH', token, body: { amountDue: 4000, periodEndsAt: '2030-01-01' } })
  assert.equal(fixed.status, 200)
  assert.equal(fixed.json.data.outstanding, 0)
  data = await details(firstYear)
  assert.equal(data.clinic.subscriptionEndsAt.slice(0, 10), '2030-01-01')

  // Deleting the renewal puts the end date back to before it.
  const before = (await Clinic.findById(firstYear).select('+subscriptionPayments')).subscriptionPayments[0].previousEndsAt
  assert.equal((await request(`/platform/clinics/${firstYear}/payments/${renewal.id}`, { method: 'DELETE', token })).status, 200)
  data = await details(firstYear)
  assert.equal(data.payments.length, 1)
  assert.equal(data.payments[0].kind, 'collection')
  assert.equal(data.payments[0].method, 'vodafone-cash')
  assert.equal(data.clinic.subscriptionEndsAt, before ? before.toISOString() : null)
  assert.equal((await request(`/platform/clinics/${firstYear}/payments/${renewal.id}`, { method: 'DELETE', token })).status, 404)

  // With no renewal left the clinic still owes its current year, less what it paid.
  assert.deepEqual(data.balance, { due: 4500, paid: 1000, outstanding: 3500, credit: 0 })
  // Deleting the collection too puts the whole year back.
  assert.equal((await request(`/platform/clinics/${firstYear}/payments/${data.payments[0].id}`, { method: 'DELETE', token })).json.data.outstanding, 4500)
  assert.deepEqual((await details(firstYear)).balance, { due: 4500, paid: 0, outstanding: 4500, credit: 0 })

  // The clinic never sees its discount.
  const ownerToken = (await request('/auth/login', { method: 'POST', body: { email: 'owner@first-price.test', password: 'password123' } })).json.data.token
  const own = await request('/clinics/current', { token: ownerToken, clinicId: firstYear })
  assert.equal(JSON.stringify(own.json).includes('4500'), false)
})

// The live database runs clinic creation in a transaction (this suite's doesn't, so it never
// took that path): several specialties saved with a session must not be refused.
test('platform admin: a new clinic with several specialties saves them within a session', async () => {
  const session = await mongoose.startSession()
  try {
    const clinicId = new mongoose.Types.ObjectId()
    const saved = await createSpecialties(clinicId, [
      { name: 'Pediatrics', department: 'general' },
      { name: 'Dermatology', department: 'general' },
      { name: 'Dentistry', department: 'general' },
    ], session)
    assert.equal(saved.length, 3)
  } finally {
    await session.endSession()
  }
})
