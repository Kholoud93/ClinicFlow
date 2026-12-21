import assert from 'node:assert/strict'
import test from 'node:test'
import { crc32, inflateRawSync } from 'node:zlib'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-export$2')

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

/** Reads a ZIP through its central directory, checking every file's CRC. */
function unzip(buffer) {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  assert.ok(end > 0, 'end of central directory')
  const count = buffer.readUInt16LE(end + 10)
  let at = buffer.readUInt32LE(end + 16)
  const files = new Map()
  for (let i = 0; i < count; i += 1) {
    assert.equal(buffer.readUInt32LE(at), 0x02014b50)
    const method = buffer.readUInt16LE(at + 10)
    const checksum = buffer.readUInt32LE(at + 16)
    const packedSize = buffer.readUInt32LE(at + 20)
    const nameLength = buffer.readUInt16LE(at + 28)
    const offset = buffer.readUInt32LE(at + 42)
    const name = buffer.subarray(at + 46, at + 46 + nameLength).toString('utf8')
    const local = offset + 30 + buffer.readUInt16LE(offset + 26) + buffer.readUInt16LE(offset + 28)
    const packed = buffer.subarray(local, local + packedSize)
    const data = method === 8 ? inflateRawSync(packed) : packed
    assert.equal(crc32(data), checksum, `crc of ${name}`)
    files.set(name, data)
    at += 46 + nameLength
  }
  return files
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

const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 9)])

test('the owner downloads the whole clinic as one ZIP; nobody else can', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Export Owner', email: 'export-owner@example.com', phone: '+201000000800', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'عيادة التصدير', slug: 'export-clinic', type: 'general', phone: '+201000000801', email: 'export@clinic.test', address: 'Street 80', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  await request('/clinics/current', { method: 'PATCH', ...owner, body: { specialtyTools: ['dental', 'photos', 'growth'] } })
  const staff = async (role, email, phone) => {
    assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: `Export ${role}`, email, phone, role, status: 'active', password: 'password123' } })).status, 201)
    return { token: (await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  }
  const admin = await staff('admin', 'admin@export.test', '+201000000802')
  const desk = await staff('receptionist', 'desk@export.test', '+201000000803')

  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'سلمى', lastName: 'حسن', phone: '+201000000805', dateOfBirth: '2019-04-02', gender: 'female' } })).json.data.id
  await request(`/specialty-tools/dental/${patientId}/teeth/36`, { method: 'PUT', ...owner, body: { status: 'filled', note: 'حشو' } })
  await request('/specialty-tools/growth', { method: 'POST', ...owner, body: { patientId, takenOn: '2026-01-10', weightKg: 21.5, heightCm: 115 } })
  const photo = await request(`/specialty-tools/photos?${new URLSearchParams({ patientId, stage: 'before', takenOn: '2026-01-05', area: 'Face' })}`, { method: 'POST', ...owner, raw: jpeg, contentType: 'image/jpeg' })
  assert.equal(photo.status, 201)

  // The owner or an admin: not the front desk.
  assert.equal((await request('/clinics/current/export', admin)).status, 200)
  assert.equal((await request('/clinics/current/export', desk)).status, 403)

  const download = await request('/clinics/current/export', owner)
  assert.equal(download.status, 200)
  assert.equal(download.headers.get('content-type'), 'application/zip')
  assert.match(download.headers.get('content-disposition'), /attachment; filename="eyadix-export-clinic-\d{4}-\d{2}-\d{2}\.zip"/)

  const files = unzip(download.bytes)
  for (const name of ['اقرأني.txt', 'المرضى.csv', 'المواعيد.csv', 'السجلات-الطبية.csv', 'الفواتير.csv', 'المدفوعات.csv', 'خريطة-الأسنان.csv', 'قياسات-النمو.csv', 'data/patients.json', 'data/clinic.json']) {
    assert.ok(files.has(name), `has ${name}`)
  }
  const patientsCsv = files.get('المرضى.csv').toString('utf8')
  assert.ok(patientsCsv.startsWith('﻿'), 'BOM for Excel')
  assert.match(patientsCsv, /سلمى,حسن/)
  assert.match(patientsCsv, /أنثى/)
  assert.match(files.get('خريطة-الأسنان.csv').toString('utf8'), /سلمى حسن,36,filled,حشو/)

  const photos = [...files.keys()].filter((name) => name.startsWith('الصور/'))
  assert.equal(photos.length, 1)
  assert.match(photos[0], /^الصور\/\d+ سلمى حسن\/2026-01-05 قبل Face [0-9a-f]{6}\.jpg$/)
  assert.deepEqual(files.get(photos[0]), jpeg)

  // No login secrets anywhere in the archive.
  const everything = [...files.values()].map((data) => data.toString('utf8')).join('\n')
  for (const secret of ['passwordHash', 'tokenHash', 'queueDisplayHash', 'twoFactor']) {
    assert.ok(!everything.includes(secret), `no ${secret}`)
  }

  // The download is on the audit log.
  const logs = await request('/audit-logs?limit=50', owner)
  assert.ok(logs.json.data.some((entry) => entry.action === 'clinic.export'))
})
