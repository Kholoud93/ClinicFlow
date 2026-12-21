import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-round8$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { addDays, clinicToday } = await import('../src/utils/clinic-time.js')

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

test('payments and claims under the patient lock, claims with none recorded, archived patients in imports', async () => {
  const today = clinicToday('Africa/Cairo')
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Eight Owner', email: 'owner@round8.test', phone: '+201000000800', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Round Eight', slug: 'round-eight', type: 'general', phone: '+201000000801', email: 'clinic@round8.test', address: 'Street 80', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'General', department: 'general' } })).json.data.id
  const visitId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Visit', durationMinutes: 30, price: 400 } })).json.data.id
  const hours = Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '00:00', end: '23:59' }))
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Eight', lastName: 'Doc', specialtyId, email: 'doc@round8.test', phone: '+201000000802', serviceIds: [visitId], workingHours: hours } })).json.data.id
  const contractId = (await request('/contracts', { method: 'POST', ...owner, body: { name: 'Eight Co', kind: 'company', coveragePercent: 50 } })).json.data.id
  const patient = async (firstName, phone, extra = {}) => (await request('/patients', { method: 'POST', ...owner, body: { firstName, lastName: 'Eight', phone, dateOfBirth: '1990-01-01', gender: 'female', ...extra } })).json.data.id
  const patients = mongoose.connection.collection('patients')
  const invoices = mongoose.connection.collection('invoices')
  const lock = (id) => patients.updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { moneyLockUntil: new Date(Date.now() + 60_000) } })
  const unlock = (id) => patients.updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { moneyLockUntil: null } })

  // Deleting a payment waits for the patient's money lock; a cancelled invoice's refund stays.
  const payer = await patient('Payer', '+201000000810')
  const bill = (await request('/invoices', { method: 'POST', ...owner, body: { patientId: payer, issuedOn: today, dueOn: today, items: [{ description: 'Visit', quantity: 1, unitPrice: 400 }] } })).json.data
  const paid = (await request('/payments', { method: 'POST', ...owner, body: { invoiceId: bill.id, amount: 400, method: 'cash', paidOn: today } })).json.data
  const refund = await request(`/payments/${paid.id}/refund`, { method: 'POST', ...owner, body: { amount: 100, paidOn: today, reason: 'Change' } })
  assert.equal(refund.status, 201, JSON.stringify(refund.json))
  await lock(payer)
  assert.equal((await request(`/payments/${refund.json.data.id}`, { method: 'DELETE', ...owner })).status, 409)
  await unlock(payer)
  assert.equal((await request(`/payments/${refund.json.data.id}`, { ...owner })).status, 200)
  await invoices.updateOne({ _id: new mongoose.Types.ObjectId(bill.id) }, { $set: { status: 'void' } })
  const onVoid = await request(`/payments/${refund.json.data.id}`, { method: 'DELETE', ...owner })
  assert.equal(onVoid.status, 409)
  assert.match(onVoid.json.message, /cancelled/)

  // Contract visits, billed.
  const contractBill = async (firstName, phone, startTime) => {
    const member = await patient(firstName, phone, { contractId })
    const visit = await request('/appointments', { method: 'POST', ...owner, body: { patientId: member, doctorId, specialtyId, serviceId: visitId, date: today, startTime, status: 'arrived', payer: 'contract' } })
    assert.equal(visit.status, 201, JSON.stringify(visit.json))
    assert.equal((await request(`/appointments/${visit.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
    return { member, visitId: visit.json.data.id }
  }
  const fromVisit = async ({ visitId: appointmentId }) => (await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId } })).json.data
  const a = await contractBill('Alpha', '+201000000811', '00:30')
  const b = await contractBill('Beta', '+201000000812', '01:00')
  const [billA, billB] = [await fromVisit(a), await fromVisit(b)]
  const claimOf = async (id) => (await invoices.findOne({ _id: new mongoose.Types.ObjectId(id) })).claim?.status

  // One busy patient doesn't stop the batch, and a retry finishes it.
  await lock(b.member)
  const partSent = await request('/contracts/claims/submit', { method: 'POST', ...owner, body: { invoiceIds: [billA.id, billB.id], submittedOn: today } })
  assert.equal(partSent.status, 409)
  assert.match(partSent.json.message, new RegExp(billB.number))
  assert.equal(await claimOf(billA.id), 'submitted')
  assert.equal(await claimOf(billB.id), 'pending')
  await unlock(b.member)
  assert.equal((await request('/contracts/claims/submit', { method: 'POST', ...owner, body: { invoiceIds: [billA.id, billB.id], submittedOn: today } })).status, 200)
  assert.equal(await claimOf(billB.id), 'submitted')
  await lock(a.member)
  assert.equal((await request('/contracts/claims/pay', { method: 'POST', ...owner, body: { invoiceIds: [billA.id, billB.id], paidOn: today } })).status, 409)
  assert.equal(await claimOf(billB.id), 'paid')
  await unlock(a.member)
  assert.equal((await request('/contracts/claims/pay', { method: 'POST', ...owner, body: { invoiceIds: [billA.id, billB.id], paidOn: today } })).status, 200)
  assert.equal(await claimOf(billA.id), 'paid')
  assert.equal(await mongoose.connection.collection('payments').countDocuments({ method: 'contract' }), 2)

  // A contract invoice with no claim recorded is waiting: listed as pending and can be sent.
  const c = await contractBill('Gamma', '+201000000813', '01:30')
  const billC = await fromVisit(c)
  await invoices.updateOne({ _id: new mongoose.Types.ObjectId(billC.id) }, { $set: { claim: null } })
  const waiting = await request('/contracts/claims?status=pending', { ...owner })
  assert.deepEqual(waiting.json.data.items.map((item) => item.invoiceId), [billC.id])
  assert.equal((await request('/contracts/claims/submit', { method: 'POST', ...owner, body: { invoiceIds: [billC.id], submittedOn: today } })).status, 200)
  assert.equal(await claimOf(billC.id), 'submitted')

  // A visit billed by hand takes the contract terms of the visit.
  const d = await contractBill('Delta', '+201000000814', '02:00')
  const byHand = await request('/invoices', { method: 'POST', ...owner, body: { patientId: d.member, appointmentId: d.visitId, issuedOn: today, dueOn: today, items: [{ description: 'Visit', quantity: 1, unitPrice: 400 }] } })
  assert.equal(byHand.status, 201, JSON.stringify(byHand.json))
  assert.equal(byHand.json.data.contractId, contractId)
  assert.equal(byHand.json.data.contractShare, 200)

  // An archived patient is never matched by an import.
  const gone = await patient('Gone', '+201000000815')
  await patients.updateOne({ _id: new mongoose.Types.ObjectId(gone) }, { $set: { deletedAt: new Date() } })
  const soon = addDays(today, 3)
  const check = await request('/appointments/import', {
    method: 'POST',
    ...owner,
    body: { rows: [{ line: 2, sourceId: 'r8:2', phone: '+201000000815', patientName: '', doctor: 'Eight Doc', date: soon, startTime: '10:00', minutes: 30 }], doctors: [{ name: 'Eight Doc', doctorId, serviceId: visitId }], dryRun: true },
  })
  assert.equal(check.status, 200, JSON.stringify(check.json))
  assert.equal(check.json.data.rows[0].status, 'no-patient')
})
