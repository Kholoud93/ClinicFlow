import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-pad$2')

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

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

test('the clinic prints on its own pad, each prescriber signs with their own signature', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner Psychiatrist', email: 'owner@pad.test', phone: '+201000000780', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مركز نفسي', slug: 'pad-clinic', type: 'mental-health', phone: '+201000000781', email: 'clinic@pad.test', address: 'Street 78', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const psychiatry = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'الطب النفسي', department: 'psychiatry' } })).json.data.id
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Owner', lastName: 'Psychiatrist', specialtyId: psychiatry, email: 'owner@pad.test', phone: '+201000000782', serviceIds: [] } })).json.data.id

  // Nothing yet: no pad, the default layout, no signatures.
  const empty = (await request('/prescription-pad', owner)).json.data
  assert.deepEqual([empty.background, empty.signatures], [null, {}])
  assert.equal(empty.layout.body.w, 57)

  // The pad, and only an image is taken.
  assert.equal((await request('/prescription-pad/background', { method: 'PUT', ...owner, body: { image: 'data:text/html;base64,PGI+' } })).status, 400)
  const saved = await request('/prescription-pad/background', { method: 'PUT', ...owner, body: { image: PNG } })
  assert.equal(saved.status, 200)
  assert.equal(typeof saved.json.data.background, 'number')
  const background = await fetch(`${baseUrl}/prescription-pad/background`, { headers: { Authorization: `Bearer ${owner.token}`, 'X-Clinic-Id': owner.clinicId } })
  assert.deepEqual([background.status, background.headers.get('content-type')], [200, 'image/png'])
  // Never kept by the browser: a new pad shows at once, and each read is checked.
  assert.equal(background.headers.get('cache-control'), 'no-store')

  // Moving where things are written.
  const layout = { ...empty.layout, body: { x: 30, y: 40, w: 60, h: 45 } }
  assert.equal((await request('/prescription-pad/layout', { method: 'PUT', ...owner, body: { layout } })).json.data.layout.body.x, 30)
  assert.equal((await request('/prescription-pad/layout', { method: 'PUT', ...owner, body: { layout: { ...layout, body: { x: 150, y: 0, w: 50, h: 50 } } } })).status, 400)

  // The owner's own signature goes on their own clinician profile.
  const signed = await request('/prescription-pad/signature', { method: 'PUT', ...owner, body: { image: PNG } })
  assert.equal(signed.status, 200)
  assert.deepEqual(Object.keys(signed.json.data.signatures), [doctorId])
  const signature = await fetch(`${baseUrl}/prescription-pad/signatures/${doctorId}`, { headers: { Authorization: `Bearer ${owner.token}`, 'X-Clinic-Id': owner.clinicId } })
  assert.equal(signature.status, 200)
  assert.equal((await request('/prescription-pad/signatures/not-an-id', owner)).status, 404)

  // The front desk can't read or change any of it.
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Desk', email: 'desk@pad.test', phone: '+201000000783', role: 'receptionist', status: 'active', password: 'password123' } })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@pad.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  assert.equal((await request('/prescription-pad', desk)).status, 403)
  assert.equal((await request('/prescription-pad/background', { method: 'PUT', ...desk, body: { image: PNG } })).status, 403)
  assert.equal((await request('/prescription-pad/signature', { method: 'PUT', ...desk, body: { image: PNG } })).status, 403)

  // A colleague prints with their own signature, never with someone else's.
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Colleague Doctor', email: 'colleague@pad.test', phone: '+201000000784', role: 'psychiatrist', status: 'active', password: 'password123' } })
  const colleagueDoctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Colleague', lastName: 'Doctor', specialtyId: psychiatry, email: 'colleague@pad.test', phone: '+201000000785', serviceIds: [] } })).json.data.id
  const colleague = { token: (await request('/auth/login', { method: 'POST', body: { email: 'colleague@pad.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  const readAs = (who, id) => fetch(`${baseUrl}/prescription-pad/signatures/${id}`, { headers: { Authorization: `Bearer ${who.token}`, 'X-Clinic-Id': who.clinicId } })
  assert.equal((await readAs(colleague, doctorId)).status, 404)
  assert.equal((await request('/prescription-pad/signature', { method: 'PUT', ...colleague, body: { image: PNG } })).status, 200)
  assert.equal((await readAs(colleague, colleagueDoctorId)).status, 200)
  assert.equal((await readAs(owner, colleagueDoctorId)).status, 200)

  // Removing them.
  assert.equal((await request('/prescription-pad/signature', { method: 'DELETE', ...owner })).json.data.signatures[doctorId], undefined)
  assert.equal((await request('/prescription-pad/background', { method: 'DELETE', ...owner })).json.data.background, null)
})

