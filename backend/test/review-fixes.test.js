import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-review-fixes$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { clinicToday, addDays } = await import('../src/utils/clinic-time.js')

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

async function setUp(tag = 'review-fixes', n = '07') {
  const owner = { token: (await request('/auth/register', { method: 'POST', body: { fullName: 'Review Owner', email: `owner@${tag}.test`, phone: `+20100000${n}00`, password: 'password123' } })).json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Review Clinic', slug: tag, type: 'general', phone: `+20100000${n}01`, email: `centre@${tag}.test`, address: 'Street 70', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    const created = await request('/staff', { method: 'POST', ...owner, body: { fullName: `Review ${role}`, email, phone, role, status: 'active', password: 'password123' } })
    assert.equal(created.status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const desk = await addStaff('receptionist', `desk@${tag}.test`, `+20100000${n}02`)
  const doctor = await addStaff('doctor', `doctor@${tag}.test`, `+20100000${n}03`)
  const accountant = await addStaff('accountant', `money@${tag}.test`, `+20100000${n}04`)
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal medicine', department: 'general' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Check-up', durationMinutes: 30, price: 400 } })).json.data.id
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: {
      firstName: 'Hala',
      lastName: 'Fouad',
      specialtyId,
      email: `doctor@${tag}.test`,
      phone: `+20100000${n}05`,
      serviceIds: [serviceId],
      workingHours: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' })),
    },
  })).json.data.id
  const addPatient = async (firstName, phone) => (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName, lastName: 'Test', phone, dateOfBirth: '1990-01-01', gender: 'female' },
  })).json.data.id
  return { owner, desk, doctor, accountant, specialtyId, serviceId, doctorId, addPatient }
}

test('access, booking and search fixes from the second review', async () => {
  const { owner, desk, doctor, accountant, specialtyId, serviceId, doctorId, addPatient } = await setUp()
  const today = clinicToday('Africa/Cairo')
  const tomorrow = addDays(today, 1)
  const yesterday = addDays(today, -1)

  // Online booking: a past time is refused and offers no slots; the reply never shows an existing file.
  const booking = (date, firstName) => request('/public/clinics/review-fixes/bookings', {
    method: 'POST',
    body: { specialtyId, doctorId, serviceId, date, startTime: '10:00', firstName, lastName: 'Online', phone: '+201000000710', dateOfBirth: '1992-02-02', gender: 'female' },
  })
  assert.equal((await booking(yesterday, 'Laila')).status, 400)
  const pastSlots = await request(`/public/clinics/review-fixes/slots?doctorId=${doctorId}&serviceId=${serviceId}&date=${yesterday}`)
  assert.equal(pastSlots.status, 200)
  assert.deepEqual(pastSlots.json.data, [])

  const existing = await addPatient('Laila', '+201000000710')
  const other = await booking(tomorrow, 'Omar')
  assert.equal(other.status, 201)
  assert.equal(other.json.data.patient.firstName, 'Omar')
  assert.equal(other.json.data.patient.dateOfBirth, undefined)
  assert.notEqual(other.json.data.appointment.patientId, existing, 'a different name on the same phone gets its own file')

  // Nobody can switch the owner off, and only the owner changes their own name.
  const staff = (await request('/staff', owner)).json.data
  const ownerRow = (staff.items ?? staff).find((item) => item.role === 'owner')
  assert.equal((await request(`/staff/${ownerRow.id}`, { method: 'PATCH', ...owner, body: { status: 'suspended' } })).status, 409)

  // A clinician writes notes only for patients on their care team.
  const stranger = await addPatient('Nour', '+201000000711')
  const note = { patientId: stranger, date: today, reason: 'Headache', diagnosis: 'Tension headache' }
  assert.equal((await request('/medical-records', { method: 'POST', ...doctor, body: note })).status, 404)
  const visit = await request('/appointments', { method: 'POST', ...owner, body: { patientId: stranger, doctorId, specialtyId, serviceId, date: tomorrow, startTime: '12:00', status: 'confirmed' } })
  assert.equal(visit.status, 201)
  assert.equal((await request('/medical-records', { method: 'POST', ...doctor, body: note })).status, 201)

  // Once the patient is in, reception can't edit the visit at all.
  assert.equal((await request(`/appointments/${visit.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'in-session' } })).status, 200)
  assert.equal((await request(`/appointments/${visit.json.data.id}`, { method: 'PATCH', ...desk, body: { notes: 'moved' } })).status, 403)

  // Seeing the finance pages and changing them are separate permissions.
  const expense = { category: 'supplies', description: 'Gloves', amount: 150, paidOn: today }
  assert.equal((await request('/finance/expenses', { method: 'POST', ...accountant, body: expense })).status, 201)
  assert.equal((await request('/clinics/current/permissions/accountant', { method: 'PUT', ...owner, body: { permissions: ['finance.view'] } })).status, 200)
  assert.equal((await request(`/finance/expenses?from=${today}&to=${today}`, accountant)).status, 200)
  assert.equal((await request('/finance/expenses', { method: 'POST', ...accountant, body: expense })).status, 403)

  // Search text is matched literally.
  assert.equal((await request('/doctors?search=(', owner)).status, 200)
})

test('third review: clinician bookings, races on slots and invoices, refunds and drafts', async () => {
  const { owner, doctor, specialtyId, serviceId, doctorId, addPatient } = await setUp('review-three', '08')
  const today = clinicToday('Africa/Cairo')
  const day = addDays(today, 2)
  const visit = (patientId, startTime, extra = {}) => ({ patientId, doctorId, specialtyId, serviceId, date: day, startTime, status: 'confirmed', ...extra })

  // A clinician can't book a patient outside their care team, or book under someone else.
  const stranger = await addPatient('Rana', '+201000000820')
  assert.equal((await request('/appointments', { method: 'POST', ...doctor, body: visit(stranger, '09:00') })).status, 404)
  const otherDoctorId = (await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Other', lastName: 'Doc', specialtyId, email: 'other@review-three.test', phone: '+201000000821', serviceIds: [serviceId] } })).json.data.id
  const mine = await addPatient('Hoda', '+201000000822')
  assert.equal((await request(`/patients/${mine}`, { method: 'PATCH', ...owner, body: { primaryDoctorId: doctorId } })).status, 200)
  assert.equal((await request('/appointments', { method: 'POST', ...doctor, body: { ...visit(mine, '09:00'), doctorId: otherDoctorId } })).status, 403)
  assert.equal((await request('/appointments', { method: 'POST', ...doctor, body: visit(mine, '09:00') })).status, 201)

  // Two bookings for one slot at the same moment: only one gets it.
  const online = (firstName, phone) => request('/public/clinics/review-three/bookings', {
    method: 'POST',
    body: { specialtyId, doctorId, serviceId, date: day, startTime: '11:00', firstName, lastName: 'Race', phone, dateOfBirth: '1990-05-05', gender: 'male' },
  })
  const raced = await Promise.all([online('Ali', '+201000000823'), online('Badr', '+201000000824')])
  assert.deepEqual(raced.map((item) => item.status).sort(), [201, 409])

  // The public page of one clinician works.
  const profile = await request(`/public/clinics/review-three/doctors/${doctorId}`)
  assert.equal(profile.status, 200)
  assert.equal(profile.json.data.id, doctorId)

  // A double click bills the session once.
  const done = await request('/appointments', { method: 'POST', ...owner, body: visit(mine, '13:00') })
  assert.equal((await request(`/appointments/${done.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
  const bills = await Promise.all([1, 2].map(() => request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: done.json.data.id } })))
  assert.deepEqual(bills.map((item) => item.status).sort(), [201, 409])
  const invoice = bills.find((item) => item.status === 201).json.data

  // Deleting a refund can't leave the invoice paid more than its total.
  const pay = () => request('/payments', { method: 'POST', ...owner, body: { invoiceId: invoice.id, amount: 400, method: 'cash', paidOn: today } })
  const first = await pay()
  assert.equal(first.status, 201)
  const refund = await request(`/payments/${first.json.data.id}/refund`, { method: 'POST', ...owner, body: { amount: 400, paidOn: today, reason: 'Paid twice by mistake' } })
  assert.equal(refund.status, 201)
  assert.equal((await pay()).status, 201)
  assert.equal((await request(`/payments/${refund.json.data.id}`, { method: 'DELETE', ...owner })).status, 409)

  // A draft stays a draft when edited, and takes no payment until issued.
  const draft = await request('/invoices', { method: 'POST', ...owner, body: { patientId: mine, issuedOn: today, dueOn: today, status: 'draft', items: [{ description: 'Kit', quantity: 1, unitPrice: 200 }] } })
  assert.equal(draft.json.data.status, 'draft')
  const edited = await request(`/invoices/${draft.json.data.id}`, { method: 'PATCH', ...owner, body: { items: [{ description: 'Kit', quantity: 1, unitPrice: 250 }] } })
  assert.equal(edited.status, 200)
  assert.equal(edited.json.data.status, 'draft')
  assert.equal((await request('/payments', { method: 'POST', ...owner, body: { invoiceId: draft.json.data.id, amount: 50, method: 'cash', paidOn: today } })).status, 409)
  // Issuing it opens it; an issued invoice never goes back to draft.
  const issued = await request(`/invoices/${draft.json.data.id}`, { method: 'PATCH', ...owner, body: { status: 'open' } })
  assert.equal(issued.json.data.status, 'open')
  assert.equal((await request(`/invoices/${draft.json.data.id}`, { method: 'PATCH', ...owner, body: { status: 'draft' } })).status, 409)
  const stillOpen = await request(`/invoices/${draft.json.data.id}`, { method: 'PATCH', ...owner, body: { status: 'paid' } })
  assert.equal(stillOpen.json.data.status, 'open')
})

test('fourth review: invitations, imports, new-visit status, billed visits and drawer closing', async () => {
  const { owner, doctor, specialtyId, serviceId, doctorId, addPatient } = await setUp('review-four', '09')
  const today = clinicToday('Africa/Cairo')
  const day = addDays(today, 2)

  // An email registered by someone else first is only invited: its owner must accept.
  const outsider = await request('/auth/register', { method: 'POST', body: { fullName: 'Early Bird', email: 'taken@review-four.test', phone: '+201000000930', password: 'password123' } })
  assert.equal(outsider.status, 201)
  const added = await request('/staff', { method: 'POST', ...owner, body: { fullName: 'Dr Real', email: 'taken@review-four.test', phone: '+201000000931', role: 'doctor', status: 'active', password: 'password123' } })
  assert.equal(added.status, 201)
  assert.equal(added.json.data.status, 'invited')
  assert.equal(added.json.data.awaitingAcceptance, true)
  assert.equal(added.json.data.fullName, 'Early Bird', 'the existing account keeps its own name')
  assert.equal((await request(`/staff/${added.json.data.id}`, { method: 'PATCH', ...owner, body: { status: 'active' } })).status, 409)
  assert.equal((await request(`/staff/${added.json.data.id}`, { method: 'PATCH', ...owner, body: { fullName: 'Renamed' } })).status, 403)
  const signIn = await request('/auth/login', { method: 'POST', body: { email: 'taken@review-four.test', password: 'password123' } })
  assert.equal(signIn.json.data.memberships.length, 0)
  assert.equal(signIn.json.data.invitations.length, 1)
  assert.equal(signIn.json.data.invitations[0].clinic.id, owner.clinicId)
  const invitee = { token: signIn.json.data.token }
  assert.equal((await request(`/auth/invitations/${added.json.data.id}/accept`, { method: 'POST', token: owner.token })).status, 404, 'only the invited account can accept')
  const accepted = await request(`/auth/invitations/${added.json.data.id}/accept`, { method: 'POST', ...invitee })
  assert.equal(accepted.status, 200)
  assert.equal(accepted.json.data.memberships.length, 1)

  // A clinician's note import only reaches patients on their care team, and names no one else.
  await addPatient('Hidden', '+201000000932')
  const imported = await request('/medical-records/import', {
    method: 'POST',
    ...doctor,
    body: { dryRun: true, rows: [{ line: 2, phone: '+201000000932', author: 'Hala Fouad', text: 'Old note' }] },
  })
  assert.equal(imported.status, 200)
  assert.equal(imported.json.data.rows[0].status, 'no-patient')
  assert.notEqual(imported.json.data.rows[0].patientName, 'Hidden Test')

  // A new visit can't start as finished.
  const patientId = await addPatient('Sara', '+201000000933')
  const visit = { patientId, doctorId, specialtyId, serviceId, date: day, startTime: '10:00' }
  assert.equal((await request('/appointments', { method: 'POST', ...owner, body: { ...visit, status: 'completed' } })).status, 400)
  const walkIn = await request('/appointments', { method: 'POST', ...owner, body: { ...visit, status: 'arrived' } })
  assert.equal(walkIn.status, 201)

  // Once billed, a visit stays with its patient.
  assert.equal((await request(`/appointments/${walkIn.json.data.id}/status`, { method: 'PATCH', ...owner, body: { status: 'completed' } })).status, 200)
  assert.equal((await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: walkIn.json.data.id } })).status, 201)
  const other = await addPatient('Mai', '+201000000934')
  assert.equal((await request(`/appointments/${walkIn.json.data.id}`, { method: 'PATCH', ...owner, body: { patientId: other } })).status, 409)

  // Two closings at once never count the same takings twice.
  await request('/payments', { method: 'POST', ...owner, body: { invoiceId: (await request(`/invoices?appointmentId=${walkIn.json.data.id}`, owner)).json.data[0].id, amount: 400, method: 'cash', paidOn: today } })
  const closings = await Promise.all([1, 2].map(() => request('/cash-drawer/close', { method: 'POST', ...owner, body: { countedCash: 400 } })))
  assert.ok(closings.every((item) => item.status === 201))
  const expected = closings.map((item) => item.json.data.expectedCash).sort()
  assert.deepEqual(expected, [0, 400])
})
