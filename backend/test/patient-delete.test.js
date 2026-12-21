import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-patient-delete$2')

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

test('deleting a patient with history: refused for desk staff, owner or admin choose delete-all or keep-history', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Patient Owner', email: 'owner@patient-delete.test', phone: '+201000000870', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Patient Delete Clinic', slug: 'patient-delete-clinic', type: 'mental-health', phone: '+201000000871', email: 'clinic@patient-delete.test', address: 'Street 87', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const staff = async (role, email, phone) => {
    assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: `Staff ${role}`, email, phone, role, status: 'active', password: 'password123' } })).status, 201)
    return { token: (await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  }
  const admin = await staff('admin', 'admin@patient-delete.test', '+201000000872')
  const desk = await staff('receptionist', 'desk@patient-delete.test', '+201000000873')

  const addPatient = async (firstName, phone) => {
    const created = await request('/patients', { method: 'POST', ...owner, body: { firstName, lastName: 'Test', phone, dateOfBirth: '1990-01-01', gender: 'female' } })
    assert.equal(created.status, 201)
    return created.json.data.id
  }
  const clinicId = new mongoose.Types.ObjectId(owner.clinicId)
  const db = mongoose.connection
  const withHistory = async (patientId) => {
    const id = new mongoose.Types.ObjectId(patientId)
    const future = new Date(Date.now() + 7 * 86400000)
    const past = new Date(Date.now() - 7 * 86400000)
    await db.collection('appointments').insertMany([
      { clinicId, patientId: id, startAt: future, endAt: future, status: 'confirmed', bookingReference: `F-${patientId}` },
      { clinicId, patientId: id, startAt: past, endAt: past, status: 'completed', bookingReference: `P-${patientId}` },
    ])
    const invoice = await db.collection('invoices').insertOne({ clinicId, patientId: id, total: 300, number: `INV-${patientId}` })
    await db.collection('payments').insertOne({ clinicId, invoiceId: invoice.insertedId, amount: 300 })
  }

  // A file with no history is simply deleted.
  const empty = await addPatient('Empty', '+201000000874')
  assert.equal((await request(`/patients/${empty}`, { method: 'DELETE', ...admin })).status, 200)
  assert.equal(await db.collection('patients').countDocuments({ _id: new mongoose.Types.ObjectId(empty) }), 0)

  // With history: desk staff can't delete, and the admin must choose.
  const kept = await addPatient('Kept', '+201000000875')
  await withHistory(kept)
  assert.equal((await request(`/patients/${kept}`, { method: 'DELETE', ...desk })).status, 403)
  assert.equal((await request(`/patients/${kept}`, { method: 'DELETE', ...admin })).status, 409)

  // Keep the history: off the lists, coming visits cancelled, past ones kept, the phone free again.
  const archived = await request(`/patients/${kept}?mode=archive`, { method: 'DELETE', ...admin })
  assert.equal(archived.status, 200)
  assert.equal(archived.json.data.archived, true)
  const keptId = new mongoose.Types.ObjectId(kept)
  const visits = await db.collection('appointments').find({ patientId: keptId }).sort({ startAt: 1 }).toArray()
  assert.deepEqual(visits.map((item) => item.status), ['completed', 'cancelled'])
  assert.equal(await db.collection('invoices').countDocuments({ patientId: keptId }), 1)
  const listed = (await request('/patients', owner)).json.data.find((item) => item.id === kept)
  assert.equal(listed.deleted, true)
  assert.equal((await request(`/patients/${kept}?mode=archive`, { method: 'DELETE', ...owner })).status, 404)
  await addPatient('Kept', '+201000000875')

  // Delete everything: the file, its visits, invoices and payments are gone.
  const gone = await addPatient('Gone', '+201000000876')
  await withHistory(gone)
  const goneId = new mongoose.Types.ObjectId(gone)
  const invoiceIds = await db.collection('invoices').distinct('_id', { patientId: goneId })
  const all = await request(`/patients/${gone}?mode=all`, { method: 'DELETE', ...owner })
  assert.equal(all.status, 200)
  assert.equal(all.json.data.archived, undefined)
  assert.equal(await db.collection('patients').countDocuments({ _id: goneId }), 0)
  assert.equal(await db.collection('appointments').countDocuments({ patientId: goneId }), 0)
  assert.equal(await db.collection('invoices').countDocuments({ patientId: goneId }), 0)
  assert.equal(await db.collection('payments').countDocuments({ invoiceId: { $in: invoiceIds } }), 0)
  assert.equal(await db.collection('payments').countDocuments({ clinicId }), 1)
})
