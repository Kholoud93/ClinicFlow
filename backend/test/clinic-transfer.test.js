import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import zlib from 'node:zlib'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-transfer$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { exportClinic, importClinic, inspectFile } = await import('../src/scripts/lib/clinic-transfer.js')

let server
let baseUrl
let target
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clinic-transfer-'))

async function request(path, { method = 'GET', token, clinicId, body, raw, contentType } = {}) {
  const headers = { 'Content-Type': contentType ?? 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (clinicId) headers['X-Clinic-Id'] = clinicId
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: raw ?? (body ? JSON.stringify(body) : undefined) })
  return { status: response.status, json: await response.json().catch(() => null) }
}

test.before(async () => {
  await connectDatabase(env.mongodbUri)
  await freshDatabase()
  target = mongoose.connection.client.db(`${mongoose.connection.db.databaseName}-target`)
  await target.dropDatabase()
  server = createApp().listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`
})

test.after(async () => {
  await mongoose.connection.dropDatabase()
  await target.dropDatabase()
  fs.rmSync(dir, { recursive: true, force: true })
  await new Promise((resolve) => server.close(resolve))
  await mongoose.disconnect()
})

async function openClinic(n, slug) {
  const email = `owner${n}@transfer.test`
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: `Owner ${n}`, email, phone: `+20100000091${n}`, password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: `عيادة ${n}`, slug, type: 'general', phone: `+20100000092${n}`, email: `clinic${n}@transfer.test`, address: 'Street 9', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  return owner
}

test('a clinic moves to another database whole, and nothing of other clinics comes with it', async () => {
  const source = mongoose.connection.db
  const owner = await openClinic(1, 'moving-clinic')
  const other = await openClinic(2, 'staying-clinic')
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Moving Desk', email: 'desk@transfer.test', phone: '+201000000930', role: 'receptionist', status: 'active', password: 'password123' } })
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'سارة', lastName: 'علي', phone: '+201000000931', dateOfBirth: '1990-01-02', gender: 'female' } })).json.data.id
  await request('/patients', { method: 'POST', ...other, body: { firstName: 'منى', lastName: 'حسن', phone: '+201000000932', dateOfBirth: '1991-01-02', gender: 'female' } })
  const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(3000, 9), Buffer.from('\n%%EOF')])
  const upload = await request(`/patient-files?${new URLSearchParams({ patientId, category: 'lab', title: 'تحليل', documentDate: '2026-11-20', fileName: 'lab.pdf' })}`, { method: 'POST', ...owner, raw: pdf, contentType: 'application/pdf' })
  assert.equal(upload.status, 201)

  // The owner happens to be a platform admin here, and the records mention the
  // other clinic's owner (say, someone who helped once).
  await source.collection('users').updateOne({ email: 'owner1@transfer.test' }, { $set: { isPlatformAdmin: true } })
  const helper = await source.collection('users').findOne({ email: 'owner2@transfer.test' })
  await source.collection('auditlogs').insertOne({ clinicId: new mongoose.Types.ObjectId(owner.clinicId), userId: helper._id, action: 'help', createdAt: new Date() })

  // Logos and photos are saved as the old API's full address.
  const ownerUser = await source.collection('users').findOne({ email: 'owner1@transfer.test' })
  await source.collection('users').updateOne({ _id: ownerUser._id }, { $set: { photo: `https://api.old.test/api/v1/public/photos/${ownerUser._id}?v=5` } })
  await source.collection('clinics').updateOne({ slug: 'moving-clinic' }, { $set: { logo: `https://api.old.test/api/v1/public/logos/${owner.clinicId}?v=7` } })

  // Suspended at the source while it moves, so no one adds to the old copy.
  await source.collection('clinics').updateOne({ slug: 'moving-clinic' }, { $set: { status: 'suspended' } })
  const file = path.join(dir, 'moving.ndjson.gz')
  const exported = await exportClinic(source, 'moving-clinic', file)
  assert.equal(exported.counts.Clinic, 1)
  assert.equal(exported.counts.Patient, 1)
  assert.equal(exported.counts.PatientFile, 1)
  assert.equal(exported.counts.Membership, 2)
  assert.equal(exported.counts.User, 3)
  // Exporting changed nothing at the source.
  assert.equal((await source.collection('users').findOne({ email: 'owner1@transfer.test' })).isPlatformAdmin, true)
  assert.equal((await source.collection('users').findOne({ email: 'owner2@transfer.test' })).accountStatus, 'active')
  // By id works as well as by address.
  assert.equal((await exportClinic(source, owner.clinicId, path.join(dir, 'by-id.ndjson.gz'))).counts.Patient, 1)

  const imported = await importClinic(target, file)
  assert.deepEqual(imported.counts, exported.counts)
  const clinicId = new mongoose.Types.ObjectId(owner.clinicId)
  assert.equal((await target.collection('clinics').findOne({ _id: clinicId })).slug, 'moving-clinic')
  assert.equal((await target.collection('clinics').findOne({ _id: clinicId })).status, 'suspended')
  assert.equal(await target.collection('clinics').countDocuments(), 1)
  const patients = await target.collection('patients').find().toArray()
  assert.deepEqual(patients.map((patient) => patient.firstName), ['سارة'])
  // The uploaded file comes back byte for byte, and everyone signs in as before.
  const stored = await target.collection('patientfiles').findOne()
  assert.ok(Buffer.from(stored.data.buffer).equals(pdf))
  const users = await target.collection('users').find({}, { sort: { email: 1 } }).toArray()
  const before = await source.collection('users').findOne({ email: 'desk@transfer.test' })
  assert.equal(users.find((user) => user.email === 'desk@transfer.test').passwordHash, before.passwordHash)
  // No one is a platform admin on the clinic's own server; the helper is there for their name only.
  assert.ok(users.every((user) => user.isPlatformAdmin === false))
  assert.equal(users.find((user) => user.email === 'owner1@transfer.test').accountStatus, 'active')
  assert.equal(users.find((user) => user.email === 'owner2@transfer.test').accountStatus, 'disabled')
  assert.equal(await target.collection('memberships').countDocuments({ clinicId: { $ne: clinicId } }), 0)

  // Not twice by mistake; on purpose, it replaces the copy.
  await assert.rejects(importClinic(target, file), /already in this database/)
  await target.collection('patients').insertOne({ clinicId, firstName: 'زيادة' })
  assert.deepEqual((await importClinic(target, file, { replace: true, activate: true, publicUrl: 'https://clinic.new.test/api/v1' })).counts, exported.counts)
  assert.equal((await target.collection('users').findOne({ _id: ownerUser._id })).photo, `https://clinic.new.test/api/v1/public/photos/${ownerUser._id}?v=5`)
  assert.equal((await target.collection('clinics').findOne({ _id: clinicId })).logo, `https://clinic.new.test/api/v1/public/logos/${owner.clinicId}?v=7`)
  assert.equal((await source.collection('clinics').findOne({ _id: clinicId })).logo, `https://api.old.test/api/v1/public/logos/${owner.clinicId}?v=7`)
  assert.equal(await target.collection('patients').countDocuments(), 1)
  assert.equal((await target.collection('clinics').findOne({ _id: clinicId })).status, 'active')
  assert.equal((await source.collection('clinics').findOne({ _id: clinicId })).status, 'suspended')

  // A file cut short in copying is refused before anything is written.
  const whole = zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').split('\n')
  const cut = path.join(dir, 'cut.ndjson.gz')
  fs.writeFileSync(cut, zlib.gzipSync(whole.slice(0, -3).join('\n')))
  await assert.rejects(inspectFile(cut), /cut short/)
  await assert.rejects(importClinic(target, cut, { replace: true }), /cut short/)
  assert.equal(await target.collection('patients').countDocuments(), 1)
})
