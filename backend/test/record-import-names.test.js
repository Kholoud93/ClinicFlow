import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-record-names$2')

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

test('a note matched by a shared phone goes to the patient it names, or to no one', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Notes Owner', email: 'owner@record-names.test', phone: '+201000000820', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Record Names Clinic', slug: 'record-names-clinic', type: 'mental-health', phone: '+201000000821', email: 'clinic@record-names.test', address: 'Street 82', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Individual Therapy', department: 'therapy' } })).json.data.id
  await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Aya', lastName: 'Samir', specialtyId, email: 'aya@record-names.test', phone: '+201000000822' } })
  const imported = await request('/patients/import', { method: 'POST', ...owner, body: { rows: [{ line: 2, firstName: 'منى', lastName: 'عادل', phone: '01000000823' }] } })
  assert.equal(imported.json.data.created, 1)

  const row = (line, patientName) => ({ line, phone: '+201000000823', patientName, date: '05/11/2025 12:02:49', author: 'Psy Aya Samir', text: `note ${line}` })
  const preview = await request('/medical-records/import', {
    method: 'POST',
    ...owner,
    body: { dryRun: true, rows: [row(2, 'منى عادل'), row(3, 'مني عادل'), row(4, 'سارة عادل'), row(5, ''), row(6, 'منى')] },
  })
  assert.equal(preview.status, 200)
  // Her sister shares the phone but was never added here: her note is not put in Mona's file.
  assert.deepEqual(preview.json.data.rows.map((item) => item.status), ['ready', 'ready', 'no-patient', 'ready', 'ready'])

  // The notes page: a page at a time, searchable by the patient, each note with its patient's name.
  await request('/medical-records/import', { method: 'POST', ...owner, body: { rows: [row(2, 'منى عادل'), row(3, 'منى عادل')] } })
  const found = await request('/medical-records?page=1&limit=1&search=' + encodeURIComponent('منى'), owner)
  assert.equal(found.status, 200)
  assert.equal(found.json.data.length, 1)
  assert.equal(found.json.meta.total, 2)
  assert.equal(found.json.data[0].patientName, 'منى عادل')
  assert.equal((await request('/medical-records?search=' + encodeURIComponent('سارة'), owner)).json.meta.total, 0)
})

test('a clinician entered in Arabic is found by the English name on their login', async () => {
  const { matchDoctorByName } = await import('../src/modules/patients/patient.service.js')
  const hamza = { _id: new mongoose.Types.ObjectId(), firstName: 'محمد', lastName: 'حمزه' }
  const aya = { _id: new mongoose.Types.ObjectId(), firstName: 'aya', lastName: 'el ergawii' }
  const accounts = new Map([[hamza._id.toString(), 'Mohammed Hamza']])
  assert.equal(matchDoctorByName([hamza, aya], 'Dr Mohamed Hamza', accounts), hamza)
  assert.equal(matchDoctorByName([hamza, aya], 'Dr Mohamed Hamza'), null)
  assert.equal(matchDoctorByName([hamza, aya], 'Psy Aya', accounts), aya)
})
