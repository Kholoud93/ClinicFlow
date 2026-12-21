import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-files$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')

let server
let baseUrl

async function request(path, { method = 'GET', token, clinicId, body, raw, contentType } = {}) {
  const headers = { 'Content-Type': contentType ?? 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (clinicId) headers['X-Clinic-Id'] = clinicId
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: raw ?? (body ? JSON.stringify(body) : undefined) })
  const type = response.headers.get('content-type') ?? ''
  if (type.startsWith('application/json')) return { status: response.status, json: await response.json(), headers: response.headers }
  return { status: response.status, bytes: Buffer.from(await response.arrayBuffer()), headers: response.headers }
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

const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(2000, 32), Buffer.from('\n%%EOF')])
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1500, 7)])

test('clinicians keep lab results and reports on the patient file; the front desk does not see them', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Files Owner', email: 'owner@files.test', phone: '+201000000600', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'عيادة الملفات', slug: 'files-clinic', type: 'general', phone: '+201000000601', email: 'clinic@files.test', address: 'Street 60', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Files Desk', email: 'desk@files.test', phone: '+201000000602', role: 'receptionist', status: 'active', password: 'password123' } })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@files.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'هدى', lastName: 'سعيد', phone: '+201000000603', dateOfBirth: '1975-04-08', gender: 'female' } })).json.data.id

  const upload = (as, details, raw, contentType) => request(`/patient-files?${new URLSearchParams({ patientId, ...details })}`, { method: 'POST', ...as, raw, contentType })

  const lab = await upload(owner, { category: 'lab', title: 'صورة دم كاملة', documentDate: '2026-11-20', fileName: 'CBC نوفمبر.pdf' }, pdf, 'application/pdf')
  assert.equal(lab.status, 201)
  assert.equal(lab.json.data.size, pdf.length)
  assert.equal(lab.json.data.addedByName, 'Files Owner')
  const scan = await upload(owner, { category: 'radiology', title: 'أشعة صدر', documentDate: '2026-12-01' }, jpeg, 'image/jpeg')
  assert.equal(scan.status, 201)

  // Not what it says it is, a type that isn't allowed, or a bad category.
  assert.equal((await upload(owner, { category: 'lab', title: 'x', documentDate: '2026-12-01' }, jpeg, 'application/pdf')).status, 400)
  assert.equal((await upload(owner, { category: 'lab', title: 'x', documentDate: '2026-12-01' }, Buffer.from('<html></html>'), 'text/html')).status, 400)
  assert.equal((await upload(owner, { category: 'x', title: 'x', documentDate: '2026-12-01' }, pdf, 'application/pdf')).status, 400)

  // Newest document first.
  const list = await request(`/patient-files?patientId=${patientId}`, owner)
  assert.deepEqual(list.json.data.map((file) => file.title), ['أشعة صدر', 'صورة دم كاملة'])
  assert.ok(!('data' in list.json.data[0]))

  const content = await request(`/patient-files/${lab.json.data.id}/content`, owner)
  assert.equal(content.status, 200)
  assert.equal(content.headers.get('content-type'), 'application/pdf')
  assert.match(content.headers.get('content-disposition'), /^inline; filename\*=UTF-8''/)
  assert.match(content.headers.get('content-security-policy'), /sandbox/)
  assert.deepEqual(content.bytes, pdf)

  // The front desk can't list, open, add or delete clinical files.
  assert.equal((await request(`/patient-files?patientId=${patientId}`, desk)).status, 403)
  assert.equal((await request(`/patient-files/${lab.json.data.id}/content`, desk)).status, 403)
  assert.equal((await upload(desk, { category: 'lab', title: 'x', documentDate: '2026-12-01' }, pdf, 'application/pdf')).status, 403)

  // A patient with files can't be deleted by mistake.
  assert.equal((await request(`/patients/${patientId}`, { method: 'DELETE', ...owner })).status, 409)

  // The full export carries the files.
  const download = await request('/clinics/current/export', owner)
  assert.equal(download.status, 200)
  const names = download.bytes.toString('latin1')
  assert.ok(download.bytes.includes(Buffer.from('ملفات-المرضى/', 'utf8')), 'files folder in the export')
  assert.ok(names.includes('%PDF-1.4'), 'the PDF itself is in the export')

  assert.equal((await request(`/patient-files/${scan.json.data.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request(`/patient-files?patientId=${patientId}`, owner)).json.data.length, 1)

  const logs = await request('/audit-logs?limit=50', owner)
  for (const action of ['file.create', 'file.list', 'file.view', 'file.delete']) {
    assert.ok(logs.json.data.some((entry) => entry.action === action), action)
  }
})
