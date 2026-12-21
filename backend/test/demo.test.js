import assert from 'node:assert/strict'
import test from 'node:test'

// The demo builder runs against its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-demo$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { createDemo } = await import('../src/scripts/create-demo.js')

let server
let baseUrl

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

async function get(path, token, clinicId) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${token}`, 'X-Clinic-Id': clinicId } })
  return (await response.json()).data
}

test('the demo clinic builds end to end and stays within the API rate limit', async () => {
  const summary = await createDemo({ api: baseUrl, password: 'demo-password-1' })
  assert.ok(summary.requests < 420, `used ${summary.requests} requests`)
  assert.equal(summary.patients, 24)
  assert.ok(summary.finishedVisits > 20)

  const login = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo-reception@eyadix.app', password: 'demo-password-1' }),
  })
  const desk = (await login.json()).data
  assert.ok(desk.token)
  const doctors = await get('/doctors', desk.token, summary.clinicId)
  assert.equal((doctors.items ?? doctors).length, 4)
  // Three patients are due back from earlier visits and have not booked.
  const followUps = await get('/appointments/follow-ups', desk.token, summary.clinicId)
  assert.ok(followUps.length >= 2, `only ${followUps.length} follow-ups due`)

  // Every specialty tool is on, and the new ones come with examples (a cast due off soon).
  const clinic = await get('/clinics/current', desk.token, summary.clinicId)
  assert.equal(clinic.specialtyTools.length, 13)
  const due = await get('/specialty-tools/due', desk.token, summary.clinicId)
  assert.ok(due.some((item) => item.type === 'cast'), JSON.stringify(due))

  // Running it again must not touch the existing demo.
  await assert.rejects(createDemo({ api: baseUrl, password: 'demo-password-1' }), /409/)
})
