import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-refresh$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { createDemo } = await import('../src/scripts/create-demo.js')
const { Appointment } = await import('../src/modules/appointments/appointment.model.js')
const { Invoice } = await import('../src/modules/invoices/invoice.model.js')
const { addDays, refreshDemoClinics, zonedDay } = await import('../src/modules/demo/demo-refresh.js')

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

test('the demo refresh closes past visits, bills them on their day and fills the coming days', async () => {
  const { clinicId } = await createDemo({ api: baseUrl, password: 'demo-password-1' })
  const today = zonedDay('Africa/Cairo').day
  const yesterday = addDays(today, -1)
  // Three visits left open on a past day, as a demo looks after a few quiet days.
  const open = await Appointment.find({ clinicId, status: { $in: ['pending', 'confirmed'] }, date: { $gte: today } }).limit(3)
  assert.ok(open.length > 0)
  for (const visit of open) {
    const days = Math.round((new Date(`${visit.date}T00:00:00Z`) - new Date(`${yesterday}T00:00:00Z`)) / 86400000)
    const shift = (date) => (date ? new Date(date.getTime() - days * 86400000) : date)
    await Appointment.updateOne({ _id: visit._id }, { $set: { date: yesterday, startAt: shift(visit.startAt), endAt: shift(visit.endAt) } })
  }

  // A day of last week the clinic was open, emptied as if the server had been off.
  let emptied = null
  for (let offset = -3; offset >= -6 && !emptied; offset -= 1) {
    const day = addDays(today, offset)
    if (await Appointment.exists({ clinicId, date: day })) emptied = day
  }
  assert.ok(emptied, 'the demo has no visits last week')
  await Appointment.deleteMany({ clinicId, date: emptied })

  const first = (await refreshDemoClinics({ force: true }))['eyadix-demo']
  assert.deepEqual(first.errors, [], JSON.stringify(first))
  assert.equal(await Appointment.countDocuments({ clinicId, date: { $lt: today }, status: { $in: ['pending', 'confirmed', 'arrived', 'in-session'] } }), 0)
  // A completed visit is billed on its own day, not the day of the refresh.
  const done = await Appointment.find({ _id: { $in: open.map((item) => item._id) }, status: 'completed' })
  for (const visit of done) {
    const invoice = await Invoice.findOne({ appointmentId: visit._id })
    if (invoice) assert.equal(String(invoice.issuedOn instanceof Date ? invoice.issuedOn.toISOString() : invoice.issuedOn).slice(0, 10), yesterday)
  }
  // A past day left empty (the server was off) gets finished, billed visits.
  assert.equal(await Appointment.countDocuments({ clinicId, date: emptied, status: 'completed' }) > 0, true, `${emptied} was not filled`)
  const refilled = await Appointment.findOne({ clinicId, date: emptied, status: 'completed' })
  assert.ok(await Invoice.exists({ appointmentId: refilled._id }))

  // The coming days have visits (a day the clinic is closed, like Friday, stays empty).
  let filled = 0
  for (let offset = 1; offset <= 4; offset += 1) {
    if (await Appointment.countDocuments({ clinicId, date: addDays(today, offset), status: { $ne: 'cancelled' } })) filled += 1
  }
  assert.ok(filled >= 3, `only ${filled} of the next 4 days have visits`)

  // Once a day: later runs the same day leave the clinic alone.
  const before = await Appointment.countDocuments({ clinicId })
  assert.deepEqual(await refreshDemoClinics(), {})
  assert.deepEqual(await refreshDemoClinics(), {})
  assert.equal(await Appointment.countDocuments({ clinicId }), before)
})
