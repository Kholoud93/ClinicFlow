import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-report$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { serverReport } = await import('../src/scripts/lib/server-report.js')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'server-report-'))
const HOUR = 60 * 60 * 1000

test.before(async () => {
  await connectDatabase(env.mongodbUri)
  await freshDatabase()
})

test.after(async () => {
  await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
  fs.rmSync(dir, { recursive: true, force: true })
})

function backup(name, ageHours, bytes = 4096) {
  const file = path.join(dir, name)
  fs.writeFileSync(file, Buffer.alloc(bytes, 1))
  const at = new Date(Date.now() - ageHours * HOUR)
  fs.utimesSync(file, at, at)
}

const healthy = 'mongo running healthy\napi running healthy\nweb running'
// The test machine's own disk may well be fuller than a server's should be.
const diskWarnPercent = 101

test('the weekly server report says all is well, and names each problem when not', async () => {
  const db = mongoose.connection.db
  await db.collection('patients').insertMany([{ firstName: 'أ' }, { firstName: 'ب' }])
  await db.collection('appointments').insertOne({ createdAt: new Date() })

  // Nothing backed up yet.
  let report = await serverReport({ db, backupDir: dir, diskWarnPercent, services: healthy })
  assert.match(report.subject, /محتاج مراجعة/)
  assert.ok(report.problems.some((item) => item.includes('مفيش ولا نسخة')))

  // Last night's backup, copied off the server: all is well.
  backup('clinicflow-2027-01-01.archive.gz', 30)
  backup('clinicflow-2027-01-02.archive.gz', 6)
  fs.writeFileSync(path.join(dir, 'offsite-status'), `ok ${new Date(Date.now() - 6 * HOUR).toISOString()}\n`)
  report = await serverReport({ db, backupDir: dir, diskWarnPercent, services: healthy, domain: 'clinic.test' })
  assert.deepEqual(report.problems, [])
  assert.equal(report.subject, '✅ سيرفر العيادة (clinic.test): كله تمام')
  assert.match(report.text, /2 نسخة/)
  assert.match(report.text, /فيها 2 مريض/)
  assert.match(report.text, /1 حجز جديد/)

  // A stopped service, a missing one, a failed copy, an old backup, and a pending reboot.
  fs.writeFileSync(path.join(dir, 'offsite-status'), `failed ${new Date().toISOString()}\n`)
  const later = new Date(Date.now() + 3 * 24 * HOUR)
  report = await serverReport({ db, backupDir: dir, diskWarnPercent, now: later, services: 'mongo running healthy\napi exited', rebootRequired: true })
  assert.equal(report.problems.length, 5)
  assert.ok(report.problems.some((item) => item.includes('الخدمة api حالتها exited')))
  assert.ok(report.problems.some((item) => item.includes('الخدمة web مش موجودة')))
  assert.ok(report.problems.some((item) => item.includes('Google Drive')))
  assert.ok(report.problems.some((item) => item.includes('آخر نسخة احتياطية من 3 يوم')))
  assert.ok(report.problems.some((item) => item.includes('إعادة تشغيل')))
  assert.ok(report.text.startsWith('محتاج مراجعة:'))
})
