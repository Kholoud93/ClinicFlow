import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-special$2')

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
  return { status: response.status, json: await response.json() }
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

test('special discount: the owner sets it, reception sees it, and new invoices start with it', async () => {
  const register = await request('/auth/register', { method: 'POST', body: { fullName: 'Dr Owner', email: 'owner@special.test', phone: '+201000000950', password: 'password123' } })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Special Clinic', slug: 'special-clinic', type: 'general', phone: '+201000000951', email: 'clinic@special.test', address: 'Street 1', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Desk', email: 'desk@special.test', phone: '+201000000952', role: 'receptionist', status: 'active', password: 'password123' } })).status, 201)
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@special.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }

  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Sessions', department: 'general' } })).json.data.id
  const session = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 45, name: 'Session', price: 800 } })).json.data
  const abroad = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, durationMinutes: 45, name: 'Abroad', price: 100, currency: 'USD', mode: 'online' } })).json.data
  const allWeek = Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' }))
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Dr', lastName: 'Owner', specialtyId, email: 'owner@special.test', phone: '+201000000953', serviceIds: [session.id, abroad.id], workingHours: allWeek },
  })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Vip', lastName: 'Test', phone: '+201000000954', dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id

  // Only the owner sets it; the desk gets 403 but still sees it on the file.
  assert.equal((await request(`/patients/${patientId}/special-discount`, { method: 'PUT', ...desk, body: { kind: 'vip', type: 'percent', value: 25 } })).status, 403)
  assert.equal((await request(`/patients/${patientId}/special-discount`, { method: 'PUT', ...owner, body: { kind: 'vip', type: 'percent', value: 120, note: 'Board member' } })).status, 400)
  const set = await request(`/patients/${patientId}/special-discount`, { method: 'PUT', ...owner, body: { kind: 'colleague', type: 'percent', value: 25, note: 'Dr colleague' } })
  assert.equal(set.status, 200)
  const seen = (await request(`/patients/${patientId}`, desk)).json.data.specialDiscount
  assert.equal(seen.kind, 'colleague')
  assert.equal(seen.value, 25)
  assert.equal(seen.note, 'Dr colleague')
  assert.equal(seen.updatedByName, 'Dr Owner')

  let hour = 9
  const completed = async (service) => {
    const appointment = (await request('/appointments', {
      method: 'POST',
      ...owner,
      body: { patientId, doctorId, specialtyId, serviceId: service.id, date: '2027-08-02', startTime: `${String(hour++).padStart(2, '0')}:00`, status: 'confirmed', ...(service.mode === 'online' ? { mode: 'online' } : {}) },
    })).json.data
    for (const status of ['arrived', 'in-session', 'completed']) {
      assert.equal((await request(`/appointments/${appointment.id}/status`, { method: 'PATCH', ...owner, body: { status } })).status, 200)
    }
    return appointment.id
  }

  // Billing a visit: 800 less 25%.
  const billed = await request('/invoices/from-appointment', { method: 'POST', ...desk, body: { appointmentId: await completed(session) } })
  assert.equal(billed.status, 201)
  assert.equal(billed.json.data.discount, 200)
  assert.equal(billed.json.data.total, 600)

  // A hand-made invoice with no discount given takes it too; an explicit one wins.
  const items = [{ description: 'Report', quantity: 1, unitPrice: 400 }]
  const auto = await request('/invoices', { method: 'POST', ...desk, body: { patientId, issuedOn: '2027-08-02', dueOn: '2027-08-02', items } })
  assert.equal(auto.json.data.discount, 100)
  // Only the owner gives a discount: the desk can't change it, the owner can.
  const deskOther = await request('/invoices', { method: 'POST', ...desk, body: { patientId, issuedOn: '2027-08-02', dueOn: '2027-08-02', items, discount: 0 } })
  assert.equal(deskOther.status, 403)
  const deskSame = await request('/invoices', { method: 'POST', ...desk, body: { patientId, issuedOn: '2027-08-02', dueOn: '2027-08-02', items, discount: 100 } })
  assert.equal(deskSame.status, 201)
  assert.equal((await request(`/invoices/${auto.json.data.id}`, { method: 'PATCH', ...desk, body: { discount: 300 } })).status, 403)
  // The desk changing the lines: the standing 25% follows the new total.
  const relined = await request(`/invoices/${auto.json.data.id}`, { method: 'PATCH', ...desk, body: { items: [{ description: 'Report', quantity: 2, unitPrice: 400 }] } })
  assert.equal(relined.status, 200)
  assert.equal(relined.json.data.discount, 200)
  const explicit = await request('/invoices', { method: 'POST', ...owner, body: { patientId, issuedOn: '2027-08-02', dueOn: '2027-08-02', items, discount: 0 } })
  assert.equal(explicit.json.data.discount, 0)
  assert.equal((await request(`/invoices/${explicit.json.data.id}`, { method: 'PATCH', ...owner, body: { discount: 50 } })).json.data.discount, 50)

  // A fixed amount is in pounds: it comes off a pound bill but not a dollar one.
  assert.equal((await request(`/patients/${patientId}/special-discount`, { method: 'PUT', ...owner, body: { kind: 'vip', type: 'fixed', value: 150, note: 'Board member' } })).status, 200)
  const fixed = await request('/invoices/from-appointment', { method: 'POST', ...desk, body: { appointmentId: await completed(session) } })
  assert.equal(fixed.json.data.discount, 150)
  const dollars = await request('/invoices/from-appointment', { method: 'POST', ...desk, body: { appointmentId: await completed(abroad) } })
  assert.equal(dollars.json.data.currency, 'USD')
  assert.equal(dollars.json.data.discount, 0)

  // A VIP can be marked with no discount at all; a colleague needs an amount.
  assert.equal((await request(`/patients/${patientId}/special-discount`, { method: 'PUT', ...owner, body: { kind: 'colleague', type: 'percent', value: 0 } })).status, 400)
  // A VIP needs the reason written next to it.
  assert.equal((await request(`/patients/${patientId}/special-discount`, { method: 'PUT', ...owner, body: { kind: 'vip', type: 'percent', value: 0 } })).status, 400)
  const vipOnly = await request(`/patients/${patientId}/special-discount`, { method: 'PUT', ...owner, body: { kind: 'vip', type: 'percent', value: 0, note: 'Hospital director' } })
  assert.equal(vipOnly.status, 200)
  const vipSeen = (await request(`/patients/${patientId}`, desk)).json.data.specialDiscount
  assert.equal(vipSeen.kind, 'vip')
  assert.equal(vipSeen.note, 'Hospital director')
  const vipBill = await request('/invoices/from-appointment', { method: 'POST', ...desk, body: { appointmentId: await completed(session) } })
  assert.equal(vipBill.json.data.discount, 0)

  // Cleared: later invoices are full price.
  const cleared = await request(`/patients/${patientId}/special-discount`, { method: 'PUT', ...owner, body: { kind: '' } })
  assert.equal(cleared.json.data.specialDiscount.kind, '')
  const full = await request('/invoices/from-appointment', { method: 'POST', ...desk, body: { appointmentId: await completed(session) } })
  assert.equal(full.json.data.discount, 0)

  // Set on a new patient: the owner can, the desk can't, and a VIP still needs the reason.
  const newVip = { firstName: 'New', lastName: 'Vip', phone: '+201000000958', dateOfBirth: '1985-01-01', gender: 'female' }
  assert.equal((await request('/patients', { method: 'POST', ...desk, body: { ...newVip, specialDiscount: { kind: 'colleague', type: 'percent', value: 50 } } })).status, 403)
  assert.equal((await request('/patients', { method: 'POST', ...owner, body: { ...newVip, specialDiscount: { kind: 'vip', type: 'percent', value: 0 } } })).status, 400)
  const createdVip = await request('/patients', { method: 'POST', ...owner, body: { ...newVip, specialDiscount: { kind: 'vip', type: 'percent', value: 10, note: 'Board member' } } })
  assert.equal(createdVip.status, 201)
  assert.equal(createdVip.json.data.specialDiscount.kind, 'vip')
  assert.equal(createdVip.json.data.specialDiscount.value, 10)
  assert.equal(createdVip.json.data.specialDiscount.note, 'Board member')
  // Editing the patient can't change it; only the owner's own endpoint does.
  const edited = await request(`/patients/${createdVip.json.data.id}`, { method: 'PATCH', ...desk, body: { specialDiscount: { kind: '' } } })
  assert.equal((await request(`/patients/${createdVip.json.data.id}`, owner)).json.data.specialDiscount.kind, 'vip', `edit returned ${edited.status}`)
  // The desk adding a patient with no special case still works.
  assert.equal((await request('/patients', { method: 'POST', ...desk, body: { ...newVip, phone: '+201000000959', specialDiscount: { kind: '' } } })).status, 201)
})
