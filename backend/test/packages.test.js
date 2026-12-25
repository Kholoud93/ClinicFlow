import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-packages$2')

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

test('a general clinic sells a laser package; finishing a laser visit takes a session, other visits do not', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Aesthetic Owner', email: 'aesthetic@example.com', phone: '+201000000900', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مركز تجميل', slug: 'aesthetic-centre', type: 'general', phone: '+201000000901', email: 'centre@aesthetic.test', address: 'Street 90', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id

  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'الليزر', department: 'general' } })).json.data.id
  const service = async (name, price) => (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name, durationMinutes: 30, price } })).json.data.id
  const laser = await service('ليزر جسم كامل', 4500)
  const botox = await service('بوتوكس', 3500)
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Reem', lastName: 'Adel', specialtyId, email: 'reem@aesthetic.test', phone: '+201000000902', serviceIds: [laser, botox] } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'نهى', lastName: 'سمير', phone: '+201000000903', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id

  // Packages are open to general clinics, and tied to the services they cover.
  const foreign = await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: 'x', sessionCount: 2, price: 1, validityDays: 30, serviceIds: ['0123456789abcdef01234567'] } })
  assert.equal(foreign.status, 400)
  const created = await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: '6 جلسات ليزر', sessionCount: 6, price: 22000, validityDays: 365, serviceIds: [laser] } })
  assert.equal(created.status, 201)
  assert.deepEqual(created.json.data.serviceIds, [laser])

  const enrollment = await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId: created.json.data.id, patientId, purchasedOn: today() } })
  assert.equal(enrollment.status, 201)
  assert.ok(enrollment.json.data.invoiceId, 'the package is invoiced once, when sold')

  const visit = async (serviceId, startTime) => {
    const booked = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date: '2027-03-01', startTime, status: 'confirmed' } })
    assert.equal(booked.status, 201)
    const done = await request(`/appointments/${booked.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })
    assert.equal(done.status, 200)
    return done.json.data
  }

  const laserVisit = await visit(laser, '11:00')
  assert.equal(laserVisit.patientPackageId, enrollment.json.data.id)
  const botoxVisit = await visit(botox, '12:00')
  assert.equal(botoxVisit.patientPackageId, null)

  const enrollments = (await request(`/packages/enrollments?patientId=${patientId}`, owner)).json.data
  assert.equal(enrollments[0].sessionsUsed, 1)

  // The covered visit is not billed again; the botox visit is.
  const billLaser = await request('/invoices', { method: 'POST', ...owner, body: { patientId, appointmentId: laserVisit.id, issuedOn: today(), dueOn: today(), items: [{ description: 'ليزر', quantity: 1, unitPrice: 4500 }] } })
  assert.equal(billLaser.status, 409)
  const billBotox = await request('/invoices', { method: 'POST', ...owner, body: { patientId, appointmentId: botoxVisit.id, issuedOn: today(), dueOn: today(), items: [{ description: 'بوتوكس', quantity: 1, unitPrice: 3500 }] } })
  assert.equal(billBotox.status, 201)

  // Undoing the finish gives the session back.
  await request(`/appointments/${laserVisit.id}/status`, { method: 'PATCH', ...owner, body: { status: 'in-session' } })
  assert.equal((await request(`/packages/enrollments?patientId=${patientId}`, owner)).json.data[0].sessionsUsed, 0)

  // A laser visit the desk billed before it finished is paid by that bill: the package keeps its session.
  const ahead = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: laser, date: '2027-03-01', startTime: '14:00', status: 'confirmed' } })
  assert.equal((await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: ahead.json.data.id } })).status, 201)
  const aheadDone = await request(`/appointments/${ahead.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })
  assert.equal(aheadDone.json.data.patientPackageId, null)
  assert.equal((await request(`/packages/enrollments?patientId=${patientId}`, owner)).json.data[0].sessionsUsed, 0)

  // A paid visit that is cancelled: once its money is refunded, its invoice closes with it.
  const later = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: botox, date: '2027-03-02', startTime: '10:00', status: 'confirmed' } })
  const laterBill = (await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: later.json.data.id } })).json.data
  // Moved after it was billed: the bill names the new day.
  const moved = await request(`/appointments/${later.json.data.id}`, { method: 'PATCH', ...owner, body: { date: '2027-03-03' } })
  assert.equal(moved.status, 200, JSON.stringify(moved.json))
  assert.equal((await request(`/invoices/${laterBill.id}`, owner)).json.data.items[0].description, 'بوتوكس · 2027-03-03')
  const laterPaid = (await request('/payments', { method: 'POST', ...owner, body: { invoiceId: laterBill.id, amount: 3500, method: 'cash', paidOn: today() } })).json.data
  assert.equal((await request(`/appointments/${later.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'cancelled' } })).status, 200)
  const half = await request(`/payments/${laterPaid.id}/refund`, { method: 'POST', ...owner, body: { amount: 1500, paidOn: today(), reason: 'cancelled' } })
  assert.equal(half.status, 201)
  assert.equal((await request(`/invoices/${laterBill.id}`, owner)).json.data.status, 'partial')
  await request(`/payments/${laterPaid.id}/refund`, { method: 'POST', ...owner, body: { amount: 2000, paidOn: today(), reason: 'cancelled' } })
  assert.equal((await request(`/invoices/${laterBill.id}`, owner)).json.data.status, 'void')
})

test('a package given by mistake can be taken back with its invoice, once nothing is left paid and no session was used', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Undo Owner', email: 'undo-package@example.com', phone: '+201000000920', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مركز تجربة', slug: 'undo-package-centre', type: 'general', phone: '+201000000921', email: 'centre@undo.test', address: 'Street 92', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'الليزر', department: 'general' } })).json.data.id
  const laser = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'ليزر', durationMinutes: 30, price: 1000 } })).json.data.id
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Mona', lastName: 'Adel', specialtyId, email: 'mona@undo.test', phone: '+201000000922', serviceIds: [laser] } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'هالة', lastName: 'سمير', phone: '+201000000923', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id
  const packageId = (await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: '3 جلسات', sessionCount: 3, price: 2500, validityDays: 90, serviceIds: [laser] } })).json.data.id
  const sell = async () => (await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId, patientId, purchasedOn: today() } })).json.data
  const remove = (id) => request(`/packages/enrollments/${id}`, { method: 'DELETE', ...owner })
  const invoiceStatus = async (id) => (await request(`/invoices/${id}`, owner)).status

  // Unpaid and unused: the package and its invoice both go.
  const first = await sell()
  assert.equal((await remove(first.id)).status, 200)
  assert.equal(await invoiceStatus(first.invoiceId), 404)

  // Paid: refused until the money is refunded, then it goes with its payments.
  const second = await sell()
  const paid = await request('/payments', { method: 'POST', ...owner, body: { invoiceId: second.invoiceId, amount: 2500, method: 'cash', paidOn: today() } })
  assert.equal(paid.status, 201)
  assert.equal((await remove(second.id)).status, 409)
  assert.equal((await request(`/payments/${paid.json.data.id}/refund`, { method: 'POST', ...owner, body: { amount: 2500, paidOn: today(), reason: 'باقة بالغلط' } })).status, 201)
  assert.equal((await remove(second.id)).status, 200)
  assert.equal(await invoiceStatus(second.invoiceId), 404)
  assert.equal((await request(`/payments?invoiceId=${second.invoiceId}`, owner)).json.data.length, 0)

  // Used: it stays.
  const third = await sell()
  const visit = (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId: laser, date: '2027-03-01', startTime: '10:00', status: 'confirmed' } })).json.data.id
  assert.equal((await request(`/appointments/${visit}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
  assert.equal((await remove(third.id)).status, 409)
  assert.equal(await invoiceStatus(third.invoiceId), 200)
})

test('a pulse package: each laser session takes its pulses, the rest is billed by the pulse', async () => {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Laser Owner', email: 'laser@example.com', phone: '+201000000910', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'مركز ليزر', slug: 'laser-centre', type: 'general', phone: '+201000000911', email: 'centre@laser.test', address: 'Street 91', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'الليزر', department: 'general' } })).json.data.id
  const laser = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'ليزر', durationMinutes: 30, price: 0, pricePerPulse: 2 } })).json.data
  assert.equal(laser.pricePerPulse, 2)
  const facial = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'تنظيف بشرة', durationMinutes: 30, price: 800 } })).json.data.id
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Dina', lastName: 'Farouk', specialtyId, email: 'dina@laser.test', phone: '+201000000912', serviceIds: [laser.id, facial] } })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'سلمى', lastName: 'حسن', phone: '+201000000913', dateOfBirth: '1992-01-01', gender: 'female' } })).json.data.id

  assert.equal((await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: 'بلا عدد', unit: 'pulses', price: 1, validityDays: 30 } })).status, 400)
  const pack = await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: '1000 نبضة', unit: 'pulses', pulseCount: 1000, price: 1500, validityDays: 365 } })
  assert.equal(pack.status, 201)
  const enrollment = (await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId: pack.json.data.id, patientId, purchasedOn: today() } })).json.data
  assert.equal(enrollment.pulsesTotal, 1000)
  // Pulses are taken on the visit, never as a whole session.
  assert.equal((await request(`/packages/enrollments/${enrollment.id}/use`, { method: 'POST', ...owner })).status, 400)
  const balance = async () => (await request(`/packages/enrollments?patientId=${patientId}`, owner)).json.data[0]

  const book = async (serviceId, startTime) => (await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date: '2027-03-01', startTime, status: 'confirmed' } })).json.data.id
  const pulses = (id, count) => request(`/appointments/${id}/pulses`, { method: 'PATCH', ...owner, body: { pulses: count } })
  const bill = (id) => request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: id } })

  // A flat-price service has no pulses.
  assert.equal((await pulses(await book(facial, '13:00'), 100)).status, 400)

  // First session: 600 pulses, all from the package; nothing to bill.
  const first = await book(laser.id, '10:00')
  assert.equal((await bill(first)).status, 409, 'pulses must be recorded first')
  const recorded = await pulses(first, 600)
  assert.equal(recorded.status, 200)
  assert.equal(recorded.json.data.pulsesFromPackages, 600)
  assert.equal((await balance()).pulsesUsed, 600)
  assert.equal((await bill(first)).status, 409)

  // Second session: 700 pulses, 400 left in the package, 300 billed at 2 each.
  const second = await book(laser.id, '11:00')
  assert.equal((await pulses(second, 700)).json.data.pulsesFromPackages, 400)
  assert.equal((await balance()).status, 'completed')
  assert.equal((await request(`/appointments/${second}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
  const unbilled = (await request('/invoices/unbilled', owner)).json.data
  assert.equal(unbilled.find((item) => item.appointmentId === second).price, 600)
  assert.equal(unbilled.some((item) => item.appointmentId === first), false)

  // Corrected to 500: the package still gives 400, and 100 are billed.
  assert.equal((await pulses(second, 500)).json.data.pulsesFromPackages, 400)
  const invoice = await bill(second)
  assert.equal(invoice.status, 201)
  assert.equal(invoice.json.data.total ?? invoice.json.data.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0), 200)
  assert.equal((await pulses(second, 900)).status, 409, 'a billed visit keeps its pulses')
  assert.equal((await request(`/appointments/${second}/status`, { method: 'PATCH', ...owner, body: { status: 'no-show' } })).status, 409, 'nor gives them back while billed')
  assert.equal((await request(`/appointments/${second}/cancel`, { method: 'POST', ...owner, body: {} })).status, 409)
  // A sold package keeps counting what it was sold in.
  assert.equal((await request(`/packages/${pack.json.data.id}`, { method: 'PATCH', ...owner, body: { unit: 'sessions', sessionCount: 5 } })).status, 409)

  // The clinician's earnings value the package pulses at the package's price per pulse (1.5), plus the extra billed.
  const earnings = (await request('/finance/earnings?from=2027-03-01&to=2027-03-01', owner)).json.data
  const dina = earnings.clinicians.find((row) => row.doctorId === doctorId)
  assert.equal(dina.unbilledSessions, 0)
  // A laser clinic pays on collected money: billed in full, nothing collected yet.
  assert.equal(dina.billed, 400 * 1.5 + 200)
  assert.equal(dina.revenue, 0)

  // A cancelled session gives its pulses back.
  assert.equal((await request(`/appointments/${first}/cancel`, { method: 'POST', ...owner, body: {} })).status, 200)
  const after = await balance()
  assert.equal(after.pulsesUsed, 400)
  assert.equal(after.status, 'active')
  // A sessions package that lists the laser service never gives a pulse visit a whole session.
  const sessions = (await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: '3 جلسات ليزر', sessionCount: 3, price: 900, validityDays: 365, serviceIds: [laser.id] } })).json.data
  await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId: sessions.id, patientId, purchasedOn: today() } })
  const third = await book(laser.id, '11:30')
  assert.equal((await pulses(third, 50)).status, 200)
  const finished = await request(`/appointments/${third}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })
  assert.equal(finished.json.data.patientPackageId, null)

  // The service stays charged by the pulse while a visit has pulses still to bill (700, with 600 left in the package)...
  const changePrice = (price) => request(`/services/${laser.id}`, { method: 'PATCH', ...owner, body: { pricePerPulse: 0, price } })
  assert.equal((await pulses(third, 700)).json.data.pulsesFromPackages, 600)
  assert.equal((await changePrice(0)).status, 409)
  // A visit its package fully covered owes nothing, but would owe a new flat price: refused for that...
  assert.equal((await pulses(third, 50)).json.data.pulsesFromPackages, 50)
  assert.equal((await changePrice(500)).status, 409)
  // ...and allowed when the flat price leaves it owing nothing.
  assert.equal((await changePrice(0)).status, 200)
  // Clearing pulses works whatever the service is now.
  assert.equal((await pulses(third, null)).status, 200)
})

test('a package lasts whole months: it ends on the same day months later (the last day of a shorter month)', async () => {
  const { addMonths } = await import('../src/modules/packages/package.service.js')
  assert.equal(addMonths('2026-12-22', 3), '2027-03-22')
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28')
  assert.equal(addMonths('2027-11-30', 3), '2028-02-29')

  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Months Owner', email: 'months@example.com', phone: '+201000000950', password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'عيادة شهور', slug: 'months-clinic', type: 'general', phone: '+201000000951', email: 'clinic@months.test', address: 'Street 9', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'منى', lastName: 'علي', phone: '+201000000952', dateOfBirth: '1990-01-01', gender: 'female' } })).json.data.id

  assert.equal((await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: 'بلا مدة', sessionCount: 2, price: 1 } })).status, 400)
  const pack = await request('/packages', { method: 'POST', ...owner, body: { department: 'general', name: '6 جلسات', sessionCount: 6, price: 6000, validityMonths: 6 } })
  assert.equal(pack.status, 201)
  assert.equal(pack.json.data.validityMonths, 6)
  assert.equal(pack.json.data.validityDays, 180)
  const sold = await request('/packages/enrollments', { method: 'POST', ...owner, body: { packageId: pack.json.data.id, patientId, purchasedOn: '2027-01-31' } })
  assert.equal(sold.status, 201)
  assert.equal(sold.json.data.expiresOn, '2027-07-31')

  // Changed back to days, the months go.
  const days = await request(`/packages/${pack.json.data.id}`, { method: 'PATCH', ...owner, body: { validityDays: 45 } })
  assert.equal(days.json.data.validityMonths, null)
  assert.equal(days.json.data.validityDays, 45)
})
