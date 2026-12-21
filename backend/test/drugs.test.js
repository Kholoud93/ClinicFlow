import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-drugs$2')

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


test('a mental-health clinic starts with the psychiatry list and keeps its own drugs', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner Psychiatrist', email: 'owner@drugs.test', phone: '+201000000760', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مركز نفسي', slug: 'drugs-clinic', type: 'mental-health', phone: '+201000000761', email: 'clinic@drugs.test', address: 'Street 76', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const psychiatry = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'الطب النفسي', department: 'psychiatry' } })).json.data.id
  assert.equal((await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Owner', lastName: 'Psychiatrist', specialtyId: psychiatry, email: 'owner@drugs.test', phone: '+201000000762', serviceIds: [] } })).status, 201)

  // The starting list, once, even when asked for twice at the same time.
  const [first, second] = await Promise.all([request('/drugs', owner), request('/drugs', owner)])
  assert.equal(first.status, 200)
  const listed = (await request('/drugs', owner)).json.data
  assert.equal(listed.length, 1499)
  assert.ok(second.json.data.length <= 1499)
  const lustral = listed.find((drug) => drug.name === 'Lustral' && drug.strength === '50 mg')
  assert.equal(lustral?.ingredient, 'Sertraline')

  // A drug of the clinic's own, with what the doctor usually writes; the same one again is refused.
  const added = await request('/drugs', { method: 'POST', ...owner, body: { name: 'Newdrug', ingredient: 'Something', strength: '10 mg', form: 'أقراص', dose: 'قرص', frequency: 'مرة يوميًا', duration: 'شهر' } })
  assert.equal(added.status, 201)
  assert.equal((await request('/drugs', { method: 'POST', ...owner, body: { name: 'Newdrug', strength: '10 mg', form: 'أقراص' } })).status, 409)
  // Usual dose on a listed drug, and hiding another.
  const edited = await request(`/drugs/${lustral.id}`, { method: 'PATCH', ...owner, body: { dose: 'قرص واحد', frequency: 'بعد الفطار', duration: 'شهر' } })
  assert.deepEqual([edited.status, edited.json.data.dose], [200, 'قرص واحد'])
  const other = listed.find((drug) => drug.name !== 'Lustral')
  assert.equal((await request(`/drugs/${other.id}`, { method: 'PATCH', ...owner, body: { hidden: true } })).json.data.hidden, true)

  // Writing it on a prescription puts it first.
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'سارة', lastName: 'علي', phone: '+201000000763', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const rx = await request('/prescriptions', { method: 'POST', ...owner, body: { patientId, date: '2026-12-11', items: [{ drugName: 'Lustral', strength: '50 mg', form: 'أقراص', dose: 'قرص واحد', frequency: 'بعد الفطار', duration: 'شهر' }] } })
  assert.equal(rx.status, 201)
  const after = (await request('/drugs', owner)).json.data
  assert.deepEqual([after[0].name, after[0].strength, after[0].uses], ['Lustral', '50 mg', 1])
  assert.equal(after.length, 1500)

  // Deleting one; the front desk neither reads nor changes the list.
  assert.equal((await request(`/drugs/${added.json.data.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request('/drugs', owner)).json.data.length, 1499)
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Desk', email: 'desk@drugs.test', phone: '+201000000764', role: 'receptionist', status: 'active', password: 'password123' } })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@drugs.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  assert.equal((await request('/drugs', desk)).status, 403)
  assert.equal((await request('/drugs', { method: 'POST', ...desk, body: { name: 'Other' } })).status, 403)
})

test('a general clinic starts with an empty list', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Owner Doctor', email: 'owner@gp-drugs.test', phone: '+201000000770', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'General', slug: 'gp-drugs', type: 'general', phone: '+201000000771', email: 'clinic@gp-drugs.test', address: 'Street 77', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const drugs = await request('/drugs', owner)
  assert.deepEqual([drugs.status, drugs.json.data], [200, []])
})
