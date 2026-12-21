import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-doctor-import$2')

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

test('a clinician list is checked, then added; bad and repeated rows are skipped', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Import Owner', email: 'owner@doctor-import.test', phone: '+201000000810', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Doctor Import Clinic', slug: 'doctor-import-clinic', type: 'mental-health', phone: '+201000000811', email: 'clinic@doctor-import.test', address: 'Street 81', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Individual Therapy', department: 'therapy' } })).json.data.id
  await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Samir', lastName: 'Fadel', specialtyId, email: 'samir@doctor-import.test', phone: '+201000000812' },
  })

  const rows = [
    { line: 2, fullName: 'د. منى عادل', specialtyId, email: 'Mona@Doctor-Import.test', phone: '٠١٠٠٠٠٠٠٨١٣', yearsExperience: '12 سنة' },
    { line: 3, firstName: 'Omar', lastName: 'Hany', specialtyId, email: 'omar@doctor-import.test', phone: '01000000814', yearsExperience: 'many' },
    { line: 4, fullName: 'Sara Nabil', specialtyId, email: 'samir@doctor-import.test', phone: '01000000815' },
    { line: 5, fullName: 'Mona Again', specialtyId, email: 'mona@doctor-import.test', phone: '01000000816' },
    { line: 6, fullName: 'Hassan', specialtyId: new mongoose.Types.ObjectId().toString(), email: 'bad', phone: '12' },
  ]

  const preview = await request('/doctors/import', { method: 'POST', ...owner, body: { rows, dryRun: true } })
  assert.equal(preview.status, 200)
  const { ready, duplicates, invalid } = preview.json.data
  assert.deepEqual({ ready, duplicates, invalid }, { ready: 2, duplicates: 2, invalid: 1 })
  const byLine = Object.fromEntries(preview.json.data.rows.map((row) => [row.line, row]))
  assert.deepEqual([byLine[2].firstName, byLine[2].lastName, byLine[2].email], ['منى', 'عادل', 'mona@doctor-import.test'])
  assert.deepEqual(byLine[3].warnings, ['years'])
  assert.equal(byLine[4].duplicateOf, 'existing')
  assert.equal(byLine[5].duplicateOf, 'file')
  assert.deepEqual(byLine[6].errors, ['name', 'email', 'phone', 'specialty'])
  assert.equal((await request('/doctors', owner)).json.data.length, 1)

  const imported = await request('/doctors/import', { method: 'POST', ...owner, body: { rows } })
  assert.equal(imported.status, 201)
  assert.equal(imported.json.data.created, 2)
  const doctors = (await request('/doctors', owner)).json.data
  assert.equal(doctors.length, 3)
  const mona = doctors.find((doctor) => doctor.email === 'mona@doctor-import.test')
  assert.equal(mona.department, 'therapy')
  assert.equal(mona.yearsExperience, 12)
  assert.deepEqual(mona.specialtyIds, [specialtyId])

  // The same file a second time adds no one.
  const again = await request('/doctors/import', { method: 'POST', ...owner, body: { rows } })
  assert.equal(again.json.data.created, 0)
  assert.equal(again.json.data.duplicates, 4)
})
