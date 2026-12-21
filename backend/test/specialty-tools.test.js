import assert from 'node:assert/strict'
import test from 'node:test'

// These run against their own database, so they never race the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-tools$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { ageInMonths } = await import('../src/modules/specialty-tools/specialty-tools.service.js')

let server
let baseUrl

async function request(path, { method = 'GET', token, clinicId, body, raw, contentType } = {}) {
  const headers = { 'Content-Type': contentType ?? 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (clinicId) headers['X-Clinic-Id'] = clinicId
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: raw ?? (body ? JSON.stringify(body) : undefined) })
  const type = response.headers.get('content-type') ?? ''
  if (type.startsWith('application/json')) return { status: response.status, json: await response.json(), type }
  return { status: response.status, bytes: Buffer.from(await response.arrayBuffer()), type }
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

// A tiny valid JPEG header followed by filler; the server only checks the first bytes.
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)])

test('age in months counts whole months', () => {
  assert.equal(ageInMonths('2024-03-15', '2024-03-15'), 0)
  assert.equal(ageInMonths('2024-03-15', '2024-04-14'), 0)
  assert.equal(ageInMonths('2024-03-15', '2024-04-15'), 1)
  assert.equal(ageInMonths('2024-03-15', '2026-03-15'), 24)
  assert.equal(ageInMonths('', '2026-03-15'), null)
})

test('dental chart, before/after photos and child growth', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Tools Owner', email: 'tools-owner@example.com', phone: '+201000000700', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Tools Clinic', slug: 'tools-clinic', type: 'general', phone: '+201000000701', email: 'tools@clinic.test', address: 'Street 70', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    const created = await request('/staff', { method: 'POST', ...owner, body: { fullName: `Tools ${role}`, email, phone, role, status: 'active', password: 'password123' } })
    assert.equal(created.status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const desk = await addStaff('receptionist', 'desk@tools.test', '+201000000702')
  const doctor = await addStaff('doctor', 'doctor@tools.test', '+201000000703')
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Dentistry', department: 'general' } })).json.data.id
  await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Hana', lastName: 'Adel', specialtyId, email: 'doctor@tools.test', phone: '+201000000704' },
  })
  const patientId = (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Omar', lastName: 'Test', phone: '+201000000705', dateOfBirth: '2024-01-10', gender: 'male' },
  })).json.data.id

  // Off until the clinic switches the tool on.
  const off = await request(`/specialty-tools/dental?patientId=${patientId}`, owner)
  assert.equal(off.status, 403)

  const settings = await request('/clinics/current', { method: 'PATCH', ...owner, body: { specialtyTools: ['dental', 'photos', 'growth', 'dental'] } })
  assert.equal(settings.status, 200)
  assert.deepEqual(settings.json.data.specialtyTools, ['dental', 'photos', 'growth'])

  // Front desk can't open clinical tools; a doctor outside the care team can't see the patient.
  assert.equal((await request(`/specialty-tools/dental?patientId=${patientId}`, desk)).status, 403)
  assert.equal((await request(`/specialty-tools/dental?patientId=${patientId}`, doctor)).status, 404)

  // ---- Dental chart ----
  const filled = await request(`/specialty-tools/dental/${patientId}/teeth/36`, { method: 'PUT', ...owner, body: { status: 'filled', note: 'Composite' } })
  assert.equal(filled.status, 200)
  assert.equal(filled.json.data.status, 'filled')
  await request(`/specialty-tools/dental/${patientId}/teeth/11`, { method: 'PUT', ...owner, body: { status: 'caries' } })
  await request(`/specialty-tools/dental/${patientId}/teeth/36`, { method: 'PUT', ...owner, body: { status: 'crown', note: 'Zirconia' } })
  assert.equal((await request(`/specialty-tools/dental/${patientId}/teeth/19`, { method: 'PUT', ...owner, body: { status: 'caries' } })).status, 400)
  assert.equal((await request(`/specialty-tools/dental/${patientId}/teeth/56`, { method: 'PUT', ...owner, body: { status: 'caries' } })).status, 400)
  assert.equal((await request(`/specialty-tools/dental/${patientId}/teeth/55`, { method: 'PUT', ...owner, body: { status: 'missing' } })).status, 200)
  let chart = await request(`/specialty-tools/dental?patientId=${patientId}`, owner)
  assert.deepEqual(chart.json.data.map((tooth) => [tooth.tooth, tooth.status]), [[11, 'caries'], [36, 'crown'], [55, 'missing']])
  // Marking a tooth healthy with no note clears it.
  await request(`/specialty-tools/dental/${patientId}/teeth/11`, { method: 'PUT', ...owner, body: { status: '', note: '' } })
  chart = await request(`/specialty-tools/dental?patientId=${patientId}`, owner)
  assert.deepEqual(chart.json.data.map((tooth) => tooth.tooth), [36, 55])

  // ---- Photos ----
  const upload = (query, raw, contentType = 'image/jpeg') =>
    request(`/specialty-tools/photos?${new URLSearchParams(query)}`, { method: 'POST', ...owner, raw, contentType })
  const before = await upload({ patientId, stage: 'before', takenOn: '2026-01-05', area: 'Face' }, jpeg)
  assert.equal(before.status, 201)
  assert.equal(before.json.data.size, jpeg.length)
  assert.equal(before.json.data.data, undefined)
  assert.equal((await upload({ patientId, stage: 'after', takenOn: '2026-03-05', area: 'Face' }, jpeg)).status, 201)
  // Not really a PNG, and an unknown type, are both refused.
  assert.equal((await upload({ patientId, stage: 'after', takenOn: '2026-03-05' }, jpeg, 'image/png')).status, 400)
  assert.equal((await upload({ patientId, stage: 'after', takenOn: '2026-03-05' }, Buffer.from('hello'), 'text/plain')).status, 400)
  assert.equal((await upload({ patientId, stage: 'later', takenOn: '2026-03-05' }, jpeg)).status, 400)

  const photos = await request(`/specialty-tools/photos?patientId=${patientId}`, owner)
  assert.deepEqual(photos.json.data.map((photo) => photo.stage), ['after', 'before'])
  const image = await request(`/specialty-tools/photos/${before.json.data.id}/image`, owner)
  assert.equal(image.status, 200)
  assert.equal(image.type, 'image/jpeg')
  assert.ok(image.bytes.equals(jpeg))
  assert.equal((await request(`/specialty-tools/photos/${before.json.data.id}/image`, doctor)).status, 404)
  assert.equal((await request(`/specialty-tools/photos/${before.json.data.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request(`/specialty-tools/photos?patientId=${patientId}`, owner)).json.data.length, 1)

  // ---- Growth ----
  assert.equal((await request('/specialty-tools/growth', { method: 'POST', ...owner, body: { patientId, takenOn: '2026-01-10' } })).status, 400)
  const first = await request('/specialty-tools/growth', { method: 'POST', ...owner, body: { patientId, takenOn: '2026-01-10', weightKg: 12, heightCm: 86, headCm: 48 } })
  assert.equal(first.status, 201)
  assert.equal(first.json.data.ageMonths, 24)
  assert.equal(first.json.data.bmi, 16.2)
  await request('/specialty-tools/growth', { method: 'POST', ...owner, body: { patientId, takenOn: '2025-07-10', weightKg: 10 } })
  const growth = await request(`/specialty-tools/growth?patientId=${patientId}`, owner)
  assert.equal(growth.json.data.dateOfBirth, '2024-01-10')
  assert.deepEqual(growth.json.data.entries.map((entry) => [entry.ageMonths, entry.bmi]), [[18, null], [24, 16.2]])
  assert.equal((await request(`/specialty-tools/growth/${first.json.data.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request(`/specialty-tools/growth?patientId=${patientId}`, owner)).json.data.entries.length, 1)

  // Every look at the chart is in the audit log.
  const log = await request('/audit-logs?action=dental.view', owner)
  assert.ok(log.json.data.length >= 1)

  // Turning a tool off hides it again.
  await request('/clinics/current', { method: 'PATCH', ...owner, body: { specialtyTools: ['dental'] } })
  assert.equal((await request(`/specialty-tools/growth?patientId=${patientId}`, owner)).status, 403)
})
