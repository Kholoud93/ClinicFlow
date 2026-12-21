import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-contracts$2')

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

const today = () => new Date().toISOString().slice(0, 10)


test('contract patients pay their share and the clinic claims the rest from the insurer', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Contract Owner', email: 'owner@contracts.test', phone: '+201000000700', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مستشفى التعاقدات', slug: 'contracts-centre', type: 'general', phone: '+201000000701', email: 'centre@contracts.test', address: 'Street 70', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Contract Desk', email: 'desk@contracts.test', phone: '+201000000702', role: 'receptionist', status: 'active', password: 'password123' } })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@contracts.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }

  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'العظام', department: 'general' } })).json.data.id
  const service = async (name, price, surgery = false) => (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name, durationMinutes: 30, price, surgery } })).json.data
  const visitService = await service('كشف عظام', 600)
  const operation = await service('تثبيت كسر', 20000, true)
  assert.equal(operation.surgery, true)
  const doctor = async (firstName, email, phone) => (await request('/doctors', { method: 'POST', ...owner, body: { firstName, lastName: 'Ortho', specialtyId, email, phone, serviceIds: [visitService.id, operation.id] } })).json.data.id
  const surgeon = await doctor('Hany', 'hany@contracts.test', '+201000000703')
  const other = await doctor('Omar', 'omar@contracts.test', '+201000000704')

  // The insurer pays 80% up to 10,000 a visit; operations only by Dr Hany; each visit needs its approval.
  const created = await request('/contracts', { method: 'POST', ...owner, body: { name: 'مصر للتأمين', kind: 'insurance', coveragePercent: 80, maxPerVisit: 10000, surgeryDoctorIds: [surgeon], requiresApproval: true, validFrom: '2027-01-01', validTo: '2027-12-31' } })
  assert.equal(created.status, 201)
  const contractId = created.json.data.id
  assert.equal((await request('/contracts', { method: 'POST', ...desk, body: { name: 'x', coveragePercent: 10 } })).status, 403)
  assert.equal((await request('/contracts', desk)).json.data.length, 1, 'the desk sees contracts to book with them')

  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'سعيد', lastName: 'منصور', phone: '+201000000705', dateOfBirth: '1970-02-02', gender: 'male', contractId, insuranceNumber: 'MI-5521' } })).json.data.id
  const patient = (await request(`/patients/${patientId}`, owner)).json.data
  assert.equal(patient.contractId, contractId)
  assert.equal(patient.insuranceCompany, 'مصر للتأمين')

  const book = (as, doctorId, serviceId, startTime, extra = {}) =>
    request('/appointments', { method: 'POST', ...as, body: { patientId, doctorId, specialtyId, serviceId, date: '2027-03-01', startTime, status: 'confirmed', payer: 'contract', ...extra } })

  // Coverage: outside the dates, an operation by a doctor the contract doesn't name.
  const late = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId: surgeon, specialtyId, serviceId: visitService.id, date: '2028-01-03', startTime: '10:00', payer: 'contract' } })
  assert.equal(late.status, 400)
  assert.equal(late.json.errors?.[0]?.message ?? late.json.details?.[0]?.message, 'expired')
  assert.equal((await book(owner, other, operation.id, '10:00')).status, 400)
  const check = await request(`/contracts/${contractId}/coverage?doctorId=${other}&serviceId=${operation.id}&date=2027-03-01`, desk)
  assert.equal(check.json.data.covered, false)
  assert.equal(check.json.data.problem, 'surgery')

  // An operation by the named surgeon is covered; the patient's own contract is used.
  const surgery = await book(desk, surgeon, operation.id, '11:00')
  assert.equal(surgery.status, 201)
  assert.equal(surgery.json.data.contractId, contractId)
  await request(`/appointments/${surgery.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })

  // No approval number yet: it can't be billed to the insurer.
  assert.equal((await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: surgery.json.data.id } })).status, 409)
  await request(`/appointments/${surgery.json.data.id}`, { method: 'PATCH', ...owner, body: { approvalNumber: 'APR-889' } })
  const bill = await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: surgery.json.data.id } })
  assert.equal(bill.status, 201)
  assert.equal(bill.json.data.contractShare, 10000, '80% of 20,000 is capped at 10,000')
  assert.equal(bill.json.data.patientShare, 10000)
  assert.equal(bill.json.data.approvalNumber, 'APR-889')
  const invoiceId = bill.json.data.id

  // The patient can pay only their share, and can't record the insurer's money.
  assert.equal((await request('/payments', { method: 'POST', ...desk, body: { invoiceId, amount: 10001, method: 'cash', paidOn: today() } })).status, 409)
  assert.equal((await request('/payments', { method: 'POST', ...desk, body: { invoiceId, amount: 100, method: 'contract', paidOn: today() } })).status, 400)
  assert.equal((await request('/payments', { method: 'POST', ...desk, body: { invoiceId, amount: 10000, method: 'cash', paidOn: today() } })).status, 201)
  assert.equal((await request(`/invoices/${invoiceId}`, owner)).json.data.status, 'partial')

  // Claims are for finance, not the front desk.
  assert.equal((await request('/contracts/claims', desk)).status, 403)
  let claims = (await request(`/contracts/claims?contractId=${contractId}`, owner)).json.data
  assert.equal(claims.items.length, 1)
  assert.equal(claims.items[0].memberNumber, 'MI-5521')
  assert.equal(claims.items[0].surgery, true)
  assert.equal(claims.totals.pending, 10000)

  assert.equal((await request('/contracts/claims/submit', { method: 'POST', ...owner, body: { invoiceIds: [invoiceId], submittedOn: '2027-03-05' } })).status, 200)
  // Once sent, the amount is fixed.
  assert.equal((await request(`/invoices/${invoiceId}`, { method: 'PATCH', ...owner, body: { discount: 1000 } })).status, 409)

  const paid = await request('/contracts/claims/pay', { method: 'POST', ...owner, body: { invoiceIds: [invoiceId], paidOn: '2027-04-10', note: 'شيك 1123' } })
  assert.equal(paid.status, 200)
  assert.equal((await request(`/invoices/${invoiceId}`, owner)).json.data.status, 'paid')
  claims = (await request('/contracts/claims?status=paid', owner)).json.data
  assert.equal(claims.totals.paid, 10000)

  // The insurer's payment can't be refunded like a patient's; the claim is reopened instead.
  const payments = (await request(`/payments?invoiceId=${invoiceId}`, owner)).json.data
  const insurerPayment = payments.find((item) => item.method === 'contract')
  assert.equal((await request(`/payments/${insurerPayment.id}/refund`, { method: 'POST', ...owner, body: { amount: 10, paidOn: today(), reason: 'xx' } })).status, 409)
  assert.equal((await request(`/contracts/claims/${invoiceId}/reopen`, { method: 'POST', ...owner })).status, 200)
  assert.equal((await request(`/invoices/${invoiceId}`, owner)).json.data.status, 'partial')

  // A rejected claim moves the whole bill to the patient.
  const rejected = await request(`/contracts/claims/${invoiceId}/reject`, { method: 'POST', ...owner, body: { note: 'خارج التغطية', rejectedOn: '2027-04-12' } })
  assert.equal(rejected.status, 200)
  assert.equal(rejected.json.data.contractShare, 0)
  assert.equal(rejected.json.data.patientShare, 20000)
  assert.equal((await request('/payments', { method: 'POST', ...desk, body: { invoiceId, amount: 10000, method: 'cash', paidOn: today() } })).status, 201)

  // A contract in use can't be deleted, only stopped; a cash visit stays cash.
  assert.equal((await request(`/contracts/${contractId}`, { method: 'DELETE', ...owner })).status, 409)
  const cash = await book(desk, other, visitService.id, '12:00', { payer: 'cash' })
  assert.equal(cash.json.data.payer, 'cash')
  assert.equal(cash.json.data.contractId, null)
})
