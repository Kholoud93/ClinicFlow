import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-examinations$2')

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

test('examinations: written on the patient file, imported once from another system', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Exam Owner', email: 'owner@exams.test', phone: '+201000000830', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Exams Clinic', slug: 'exams-clinic', type: 'mental-health', phone: '+201000000831', email: 'clinic@exams.test', address: 'Street 83', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Psychiatry', department: 'psychiatry' } })).json.data.id
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Mohamed', lastName: 'Hamza', specialtyId, email: 'hamza@exams.test', phone: '+201000000832' } })).json.data.id
  await request('/patients/import', { method: 'POST', ...owner, body: { rows: [{ line: 2, firstName: 'منى', lastName: 'عادل', phone: '01000000833' }] } })
  const patientId = (await request('/patients?search=01000000833', owner)).json.data[0].id

  // Written by hand: empty answers are dropped, an empty sheet is refused.
  assert.equal((await request('/examinations', { method: 'POST', ...owner, body: { patientId, date: '2026-12-01', sections: [{ title: 'HPI', text: ' ', fields: [] }] } })).status, 400)
  const created = await request('/examinations', {
    method: 'POST',
    ...owner,
    body: { patientId, date: '2026-12-01', sections: [{ title: 'HPI', text: 'Low mood' }, { title: 'MSE', fields: [{ label: 'Mood & Affect', value: 'Depressed' }, { label: 'Insight', value: '' }] }] },
  })
  assert.equal(created.status, 201)
  assert.deepEqual(created.json.data.sections, [{ title: 'HPI', text: 'Low mood', fields: [] }, { title: 'MSE', text: '', fields: [{ label: 'Mood & Affect', value: 'Depressed' }] }])
  assert.equal(created.json.data.authorName, 'Exam Owner')
  const edited = await request(`/examinations/${created.json.data.id}`, { method: 'PATCH', ...owner, body: { date: '2026-12-02', sections: [{ title: 'HPI', text: 'Better' }] } })
  assert.equal(edited.json.data.date, '2026-12-02')

  // From a Dentolize backup: matched by phone and name, the author by name, once only.
  const rows = [{ line: 2, sourceId: 'dentolize:t1', phone: '+201000000833', patientName: 'منى عادل', date: '05/11/2025 12:02:49', author: 'Dr Mohamed Hamza', sections: [{ title: 'Complaint - Patient', text: 'Insomnia' }] }]
  const check = await request('/examinations/import', { method: 'POST', ...owner, body: { rows, dryRun: true } })
  assert.equal(check.status, 200)
  assert.deepEqual(check.json.data.rows.map((row) => row.status), ['ready'])
  const run = await request('/examinations/import', { method: 'POST', ...owner, body: { rows } })
  assert.equal(run.json.data.created, 1)
  const again = await request('/examinations/import', { method: 'POST', ...owner, body: { rows } })
  assert.equal(again.json.data.duplicates, 1)

  const list = (await request(`/examinations?patientId=${patientId}`, owner)).json.data
  assert.equal(list.length, 2)
  const imported = list.find((item) => item.imported)
  assert.equal(imported.date, '2025-11-05')
  assert.equal(imported.doctorId, doctorId)
  assert.equal(imported.authorName, 'Mohamed Hamza')

  // A patient with examinations is not deleted with them.
  assert.equal((await request(`/patients/${patientId}`, { method: 'DELETE', ...owner })).status, 409)
  assert.equal((await request(`/examinations/${created.json.data.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request(`/examinations?patientId=${patientId}`, owner)).json.data.length, 1)
})
