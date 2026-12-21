import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-import-size$2')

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

test('a whole patient list of a few thousand comes in one go', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Import Owner', email: 'owner@import-size.test', phone: '+201000000790', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Import Clinic', slug: 'import-size-clinic', type: 'general', phone: '+201000000791', email: 'clinic@import-size.test', address: 'Street 79', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id

  // 3000 patients with notes: more than the old 2000 rows and more than 1 MB.
  const rows = Array.from({ length: 3000 }, (_, index) => ({
    line: index + 2,
    fullName: `Patient Number ${index + 1}`,
    phone: `01${String(100000000 + index).padStart(9, '0')}`,
    notes: 'x'.repeat(400),
  }))
  // The last one repeats the first one: found as a duplicate across the whole file.
  rows.push({ line: 3002, fullName: 'patient number 1', phone: rows[0].phone })
  assert.ok(JSON.stringify({ rows }).length > 1024 * 1024)

  const preview = await request('/patients/import', { method: 'POST', ...owner, body: { rows, dryRun: true } })
  assert.equal(preview.status, 200)
  assert.deepEqual([preview.json.data.ready, preview.json.data.duplicates], [3000, 1])

  const imported = await request('/patients/import', { method: 'POST', ...owner, body: { rows } })
  assert.equal(imported.status, 201)
  assert.equal(imported.json.data.created, 3000)
  assert.equal((await request('/patients?limit=1', owner)).json.meta.total, 3000)
})
