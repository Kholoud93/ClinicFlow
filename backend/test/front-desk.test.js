import assert from 'node:assert/strict'
import test from 'node:test'

// These run against their own database, so they never race the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-desk$2')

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

/** A working day (Sunday to Thursday) on or after `offset` days from today in Cairo. */
function workday(offset) {
  let date = addDays(clinicToday('Africa/Cairo'), offset)
  while ([5, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay())) date = addDays(date, 1)
  return date
}

/** The first working day after `date` (two offsets can land on the same day after a weekend). */
function workdayAfter(date) {
  let next = addDays(date, 1)
  while ([5, 6].includes(new Date(`${next}T00:00:00Z`).getUTCDay())) next = addDays(next, 1)
  return next
}

async function setUpClinic(tag = 'desk', n = 9) {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Desk Owner', email: `${tag}-owner@example.com`, phone: `+201000000${n}00`, password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: `${tag} Clinic`, slug: `${tag}-clinic`, type: 'general', phone: `+201000000${n}01`, email: `${tag}@clinic.test`, address: 'Street 90', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    const created = await request('/staff', { method: 'POST', ...owner, body: { fullName: `Desk ${role}`, email, phone, role, status: 'active', password: 'password123' } })
    assert.equal(created.status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const desk = await addStaff('receptionist', `desk@${tag}.test`, `+201000000${n}02`)
  const doctor = await addStaff('doctor', `doctor@${tag}.test`, `+201000000${n}03`)
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal medicine', department: 'general' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Check-up', durationMinutes: 20, price: 400 } })).json.data.id
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: {
      firstName: 'Mona',
      lastName: 'Sherif',
      specialtyId,
      email: `doctor@${tag}.test`,
      phone: `+201000000${n}04`,
      serviceIds: [serviceId],
      // Open every day, so the tests can book today whatever day they run.
      workingHours: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' })),
    },
  })).json.data.id
  const addPatient = async (firstName, phone) => (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName, lastName: 'Test', phone, dateOfBirth: '1990-01-01', gender: 'female' },
  })).json.data.id
  return { owner, desk, doctor, specialtyId, serviceId, doctorId, addPatient }
}

test('front desk: drawer closing, follow-ups due and the end-of-day summary', async () => {
  const { owner, desk, doctor, specialtyId, serviceId, doctorId, addPatient } = await setUpClinic()
  const today = clinicToday('Africa/Cairo')
  const patientId = await addPatient('Huda', '+201000000905')

  // --- Drawer -----------------------------------------------------------
  assert.equal((await request('/cash-drawer/current', doctor)).status, 403)
  const empty = await request('/cash-drawer/current', desk)
  assert.equal(empty.status, 200)
  assert.equal(empty.json.data.expectedCash, 0)
  assert.equal(empty.json.data.lastClosing, null)
  assert.equal(empty.json.data.ownerPhone, '+201000000900')

  const invoice = (await request('/invoices', {
    method: 'POST',
    ...desk,
    body: { patientId, issuedOn: today, dueOn: today, items: [{ description: 'Check-up', quantity: 1, unitPrice: 600 }] },
  })).json.data
  const pay = (amount, method) => request('/payments', { method: 'POST', ...desk, body: { invoiceId: invoice.id, amount, method, paidOn: today } })
  const cashPayment = (await pay(400, 'cash')).json.data
  assert.equal((await pay(200, 'instapay')).status, 201)
  assert.equal((await request(`/payments/balances/${patientId}/deposit`, { method: 'POST', ...desk, body: { amount: 300, method: 'cash', date: today } })).status, 201)
  assert.equal((await request(`/payments/${cashPayment.id}/refund`, { method: 'POST', ...owner, body: { amount: 100, paidOn: today, reason: 'Overcharged' } })).status, 201)
  assert.equal((await request(`/payments/balances/${patientId}/withdraw`, { method: 'POST', ...owner, body: { amount: 50, method: 'cash', date: today } })).status, 201)
  // Paying from the balance moves no money through the drawer.
  const second = (await request('/invoices', {
    method: 'POST',
    ...desk,
    body: { patientId, issuedOn: today, dueOn: today, items: [{ description: 'Follow-up', quantity: 1, unitPrice: 100 }] },
  })).json.data
  assert.equal((await request('/payments', { method: 'POST', ...desk, body: { invoiceId: second.id, amount: 100, method: 'balance', paidOn: today } })).status, 201)

  const open = (await request('/cash-drawer/current', desk)).json.data
  assert.equal(open.expectedCash, 550) // 400 + 300 - 100 - 50
  assert.equal(open.byMethod.instapay, 200)
  assert.equal(open.movements.length, 5)
  assert.equal(open.movements[0].patientName, 'Huda Test')

  assert.equal((await request('/cash-drawer/close', { method: 'POST', ...desk, body: { countedCash: -5 } })).status, 400)
  const closed = await request('/cash-drawer/close', { method: 'POST', ...desk, body: { countedCash: 500, notes: 'Gave change twice' } })
  assert.equal(closed.status, 201)
  assert.equal(closed.json.data.expectedCash, 550)
  assert.equal(closed.json.data.difference, -50)
  assert.equal(closed.json.data.closedByName, 'Desk receptionist')
  assert.equal(closed.json.data.movements, 5)

  // The next shift starts empty and only counts what comes after.
  const next = (await request('/cash-drawer/current', desk)).json.data
  assert.equal(next.expectedCash, 0)
  assert.equal(next.lastClosing.difference, -50)
  assert.equal((await pay(100, 'cash')).status, 201)
  assert.equal((await request('/cash-drawer/current', desk)).json.data.expectedCash, 100)
  const history = await request('/cash-drawer/closings', owner)
  assert.equal(history.json.data.length, 1)
  assert.equal(history.json.data[0].byMethod.cash, 550)

  // --- Follow-ups -------------------------------------------------------
  const visitDate = workday(-20)
  const visit = (await request('/appointments', {
    method: 'POST',
    ...desk,
    body: { patientId, doctorId, specialtyId, serviceId, date: visitDate, startTime: '10:00', status: 'confirmed' },
  })).json.data
  await request(`/appointments/${visit.id}/status`, { method: 'PATCH', ...doctor, body: { status: 'completed' } })
  const followUp = (body, who = doctor) => request(`/appointments/${visit.id}/follow-up`, { method: 'PATCH', ...who, body })
  const due = async () => (await request('/appointments/follow-ups', desk)).json.data

  assert.equal((await followUp({ followUpOn: visitDate })).status, 400)
  assert.equal((await followUp({})).status, 400)
  const set = await followUp({ followUpOn: addDays(today, -3) })
  assert.equal(set.status, 200)
  assert.equal(set.json.data.followUpOn, addDays(today, -3))

  let list = await due()
  assert.equal(list.length, 1)
  assert.equal(list[0].patientName, 'Huda Test')
  assert.equal(list[0].doctorName, 'Mona Sherif')
  assert.equal(list[0].visitDate, visitDate)

  // Booking the patient again takes them off the list; cancelling brings them back.
  const rebooked = (await request('/appointments', {
    method: 'POST',
    ...desk,
    body: { patientId, doctorId, specialtyId, serviceId, date: workday(2), startTime: '11:00', status: 'confirmed' },
  })).json.data
  assert.equal((await due()).length, 0)
  await request(`/appointments/${rebooked.id}/cancel`, { method: 'POST', ...desk, body: {} })
  assert.equal((await due()).length, 1)

  // A follow-up more than a week away is not listed yet.
  await followUp({ followUpOn: addDays(today, 20) })
  assert.equal((await due()).length, 0)
  await followUp({ followUpOn: addDays(today, 5) })
  assert.equal((await due()).length, 1)

  const contacted = await followUp({ contacted: true }, desk)
  assert.ok(contacted.json.data.followUpContactedAt)
  assert.ok((await due())[0].contactedAt)
  await followUp({ closed: true }, desk)
  assert.equal((await due()).length, 0)
  // A new date reopens it and clears the old contact.
  const reopened = await followUp({ followUpOn: addDays(today, 1) })
  assert.equal(reopened.json.data.followUpClosedAt, null)
  assert.equal(reopened.json.data.followUpContactedAt, null)
  assert.equal((await due()).length, 1)

  // --- Day summary ------------------------------------------------------
  assert.equal((await request('/reports/day-summary', desk)).status, 403)
  const summary = await request(`/reports/day-summary?date=${today}`, owner)
  assert.equal(summary.status, 200)
  // 400 cash + 200 InstaPay - 100 refunded + 100 cash after the closing, and the 300 cash deposit
  // less 50 given back, as the drawer counts them; the balance payment is not income.
  assert.equal(summary.json.data.income, 850)
  assert.equal(summary.json.data.byMethod.cash, 650)
  assert.equal(summary.json.data.newPatients, 1)
  assert.equal(summary.json.data.tomorrow.date, addDays(today, 1))

  const pastDay = await request(`/reports/day-summary?date=${visitDate}`, owner)
  assert.equal(pastDay.json.data.visits.completed, 1)
  assert.equal(pastDay.json.data.doctors[0].name, 'Mona Sherif')
  assert.equal(pastDay.json.data.doctors[0].completed, 1)
})

test('queue, waiting-room screen and the patient visit page', async () => {
  const { owner, desk, doctor, specialtyId, serviceId, doctorId, addPatient } = await setUpClinic('queue', 8)
  const today = clinicToday('Africa/Cairo')
  const [amal, basma, camilia] = [
    await addPatient('Amal', '+201000000810'),
    await addPatient('Basma', '+201000000811'),
    await addPatient('Camilia', '+201000000812'),
  ]
  const book = async (patientId, date, startTime, status = 'confirmed') => {
    const created = await request('/appointments', { method: 'POST', ...desk, body: { patientId, doctorId, specialtyId, serviceId, date, startTime, status } })
    assert.equal(created.status, 201, JSON.stringify(created.json))
    return created.json.data
  }
  const first = await book(amal, today, '09:00')
  const second = await book(basma, today, '09:20')
  const third = await book(camilia, today, '09:40')
  const setStatus = (visit, status, who = desk) => request(`/appointments/${visit.id}/status`, { method: 'PATCH', ...who, body: { status } })
  for (const visit of [first, second, third]) assert.equal((await setStatus(visit, 'arrived')).status, 200)

  // --- Queue on the day board ---------------------------------------------
  const queueOf = async () => {
    const board = (await request(`/appointments/day?date=${today}`, desk)).json.data
    return Object.fromEntries(board.map((item) => [item.id, item.queue]))
  }
  let queue = await queueOf()
  assert.deepEqual(queue[first.id], { ahead: 0, waitMinutes: 0 })
  assert.deepEqual(queue[second.id], { ahead: 1, waitMinutes: 20 })
  assert.deepEqual(queue[third.id], { ahead: 2, waitMinutes: 40 })

  assert.equal((await setStatus(first, 'in-session', doctor)).status, 200)
  queue = await queueOf()
  assert.equal(queue[first.id], null)
  assert.equal(queue[second.id].ahead, 1)
  assert.ok(queue[second.id].waitMinutes >= 19 && queue[second.id].waitMinutes <= 20)
  assert.equal(queue[third.id].ahead, 2)

  // --- Waiting-room screen --------------------------------------------------
  assert.equal((await request('/public/queue/not-a-real-screen-token')).status, 404)
  assert.equal((await request('/clinics/current/queue-display', { method: 'POST', ...desk })).status, 403)
  const screen = await request('/clinics/current/queue-display', { method: 'POST', ...owner })
  assert.equal(screen.status, 201)
  const token = screen.json.data.token
  assert.equal((await request('/clinics/current', owner)).json.data.queueDisplay, true)
  const shown = await request(`/public/queue/${token}`)
  assert.equal(shown.status, 200)
  assert.equal(shown.json.data.clinic.name, 'queue Clinic')
  assert.equal(shown.json.data.doctors.length, 1)
  assert.equal(shown.json.data.doctors[0].name, 'Mona Sherif')
  assert.equal(shown.json.data.doctors[0].inSession[0].name, 'Amal T.')
  assert.deepEqual(shown.json.data.doctors[0].waiting.map((item) => item.name), ['Basma T.', 'Camilia T.'])
  // A new link replaces the old one, and turning it off stops both.
  const again = (await request('/clinics/current/queue-display', { method: 'POST', ...owner })).json.data.token
  assert.equal((await request(`/public/queue/${token}`)).status, 404)
  assert.equal((await request('/clinics/current/queue-display', { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request(`/public/queue/${again}`)).status, 404)

  // --- Patient visit page ---------------------------------------------------
  assert.ok(second.visitToken)
  const tampered = `${second.id}.AAAAAAAAAAAAAAAAAAAAAA`
  assert.equal((await request(`/public/visits/${tampered}`)).status, 404)
  const waiting = (await request(`/public/visits/${second.visitToken}`)).json.data
  assert.equal(waiting.clinic.name, 'queue Clinic')
  assert.equal(waiting.visit.doctorName, 'Mona Sherif')
  assert.equal(waiting.patient.firstName, 'Basma')
  assert.equal(waiting.queue.ahead, 1)
  assert.equal(waiting.visit.canCancel, false)
  const inside = (await request(`/public/visits/${first.visitToken}`)).json.data
  assert.equal(inside.queue.inSession, true)

  // The bill for the visit, with what is left to pay.
  const invoice = (await request('/invoices/from-appointment', { method: 'POST', ...desk, body: { appointmentId: first.id } })).json.data
  await request('/payments', { method: 'POST', ...desk, body: { invoiceId: invoice.id, amount: 100, method: 'cash', paidOn: today } })
  const billed = (await request(`/public/visits/${first.visitToken}`)).json.data
  assert.equal(billed.bills.length, 1)
  assert.equal(billed.bills[0].total, 400)
  assert.equal(billed.bills[0].paid, 100)
  assert.equal(billed.bills[0].remaining, 300)

  // An upcoming visit can be confirmed, then cancelled, by the patient.
  const later = await book(amal, addDays(today, 3), '12:00', 'pending')
  const before = (await request(`/public/visits/${later.visitToken}`)).json.data
  assert.equal(before.visit.canConfirm, true)
  assert.equal(before.visit.canCancel, true)
  const confirmed = await request(`/public/visits/${later.visitToken}/confirm`, { method: 'POST' })
  assert.equal(confirmed.status, 200)
  assert.equal(confirmed.json.data.visit.status, 'confirmed')
  assert.equal(confirmed.json.data.visit.canConfirm, false)
  assert.equal((await request(`/public/visits/${later.visitToken}/confirm`, { method: 'POST' })).status, 409)

  // Contact details filled in before coming.
  assert.equal((await request(`/public/visits/${later.visitToken}/details`, { method: 'PATCH', body: { email: 'not-an-email' } })).status, 400)
  const filled = await request(`/public/visits/${later.visitToken}/details`, {
    method: 'PATCH',
    body: { address: 'Nasr City', email: 'amal@example.com', emergencyContact: { name: 'Hany', relationship: 'Husband', phone: '01000000999' } },
  })
  assert.equal(filled.status, 200)
  assert.equal(filled.json.data.patient.address, 'Nasr City')
  const record = (await request(`/patients/${amal}`, owner)).json.data
  assert.equal(record.address, 'Nasr City')
  assert.equal(record.emergencyContact.name, 'Hany')

  const cancelled = await request(`/public/visits/${later.visitToken}/cancel`, { method: 'POST' })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.json.data.visit.status, 'cancelled')
  assert.equal((await request(`/public/visits/${later.visitToken}/cancel`, { method: 'POST' })).status, 409)

  // The clinician and the front desk hear about both, once each.
  const choices = async (who) => (await request('/notifications', who)).json.data
    .filter((item) => item.appointmentId === later.id)
    .map((item) => [item.type, item.patientName, item.visitDate, item.visitTime])
    .sort()
  const expected = [
    ['patient-cancelled', 'Amal Test', addDays(today, 3), '12:00'],
    ['patient-confirmed', 'Amal Test', addDays(today, 3), '12:00'],
  ]
  assert.deepEqual(await choices(doctor), expected)
  assert.deepEqual(await choices(desk), expected)
  assert.deepEqual(await choices(owner), [])

  // Links stop working a month after the visit.
  const old = await book(basma, addDays(today, -40), '10:00')
  assert.equal((await request(`/public/visits/${old.visitToken}`)).status, 410)
})

test('expected turn on the visit page, and calling off a clinician day', async () => {
  const { owner, desk, doctor, specialtyId, serviceId, doctorId, addPatient } = await setUpClinic('dayoff', 7)
  const day = workday(5)
  const [hala, iman, jana] = [
    await addPatient('Hala', '+201000000710'),
    await addPatient('Iman', '+201000000711'),
    await addPatient('Jana', '+201000000712'),
  ]
  const book = async (patientId, startTime, who = desk) => {
    const created = await request('/appointments', { method: 'POST', ...who, body: { patientId, doctorId, specialtyId, serviceId, date: day, startTime, status: 'confirmed' } })
    assert.equal(created.status, 201, JSON.stringify(created.json))
    return created.json.data
  }
  const second = await book(iman, '10:20')
  const first = await book(hala, '10:00')
  const third = await book(jana, '10:40')

  // Each patient sees their expected turn among the clinician's visits that day.
  const turnOf = async (visit) => (await request(`/public/visits/${visit.visitToken}`)).json.data.dayTurn
  assert.deepEqual(await turnOf(first), { number: 1, total: 3 })
  assert.deepEqual(await turnOf(second), { number: 2, total: 3 })
  assert.deepEqual(await turnOf(third), { number: 3, total: 3 })
  assert.equal((await request(`/appointments/${first.id}/cancel`, { method: 'POST', ...desk, body: {} })).status, 200)
  assert.deepEqual(await turnOf(second), { number: 1, total: 2 })
  assert.equal(await turnOf(first), null)

  // The clinician calls off the day from their own screen; they can't do it for someone else.
  const preview = await request(`/appointments/day-off?date=${day}`, doctor)
  assert.equal(preview.status, 200)
  assert.equal(preview.json.data.open, 2)
  const other = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Nour', lastName: 'Adel', specialtyId, email: 'nour@dayoff.test', phone: '+201000000705', serviceIds: [serviceId], workingHours: Array.from({ length: 7 }, (_, d) => ({ day: d, enabled: true, start: '00:00', end: '23:59' })) },
  })).json.data.id
  const othersVisit = (await request('/appointments', { method: 'POST', ...desk, body: { patientId: hala, doctorId: other, specialtyId, serviceId, date: day, startTime: '11:00', status: 'confirmed' } })).json.data
  const off = await request('/appointments/day-off', { method: 'POST', ...doctor, body: { doctorId: other, date: day } })
  assert.equal(off.status, 200)
  assert.equal(off.json.data.cancelled, 2)
  assert.deepEqual(off.json.data.items.map((item) => [item.patientName, item.startTime, item.messagedAt]), [['Iman Test', '10:20', null], ['Jana Test', '10:40', null]])
  // The other clinician's visit is untouched.
  assert.equal((await request(`/appointments/${othersVisit.id}`, owner)).json.data.status, 'confirmed')
  const page = (await request(`/public/visits/${second.visitToken}`)).json.data
  assert.equal(page.visit.status, 'cancelled')
  assert.equal(page.visit.doctorOff, true)
  assert.equal(page.dayTurn, null)
  // A visit the desk cancelled by hand is not on the day-off list.
  const listed = (await request('/appointments/absences', desk)).json.data
  assert.deepEqual(listed.map((item) => item.id).sort(), [second.id, third.id].sort())
  assert.equal(listed[0].patientPhone, '+201000000711')

  // The desk is told; the clinician who did it is not.
  const dayOffNotices = async (who) => (await request('/notifications', who)).json.data.filter((item) => item.type === 'doctor-absent')
  const notices = await dayOffNotices(desk)
  assert.equal(notices.length, 1)
  assert.equal(notices[0].doctorName, 'Mona Sherif')
  assert.equal(notices[0].visitDate, day)
  assert.equal(notices[0].count, 2)
  assert.equal((await dayOffNotices(doctor)).length, 0)

  // The desk messages each patient and it is noted.
  const messaged = await request(`/appointments/${second.id}/absence-messaged`, { method: 'POST', ...desk })
  assert.equal(messaged.status, 200)
  assert.ok(messaged.json.data.messagedAt)
  assert.equal((await request(`/appointments/${first.id}/absence-messaged`, { method: 'POST', ...desk })).status, 404)

  // The desk can call off the other clinician's day; nothing left to cancel is fine.
  const deskOff = await request('/appointments/day-off', { method: 'POST', ...desk, body: { doctorId: other, date: day } })
  assert.equal(deskOff.status, 200)
  assert.equal(deskOff.json.data.cancelled, 1)
  assert.equal((await dayOffNotices(desk)).length, 1)
  const again = await request('/appointments/day-off', { method: 'POST', ...desk, body: { doctorId: other, date: day } })
  assert.equal(again.json.data.cancelled, 0)

  // The days called off: a clinician sees their own.
  const mine = (await request('/appointments/days-off', doctor)).json.data
  assert.deepEqual(mine.map((item) => [item.doctorName, item.date, item.count]), [['Mona Sherif', day, 2]])
  assert.equal((await request('/appointments/days-off', desk)).json.data.length, 2)

  // While the day is off nothing can be booked with the clinician that day: not by the desk, not on the site,
  // and a visit cancelled by hand can't be brought back onto it.
  const taker = await addPatient('Kamla', '+201000000713')
  const refused = await request('/appointments', { method: 'POST', ...desk, body: { patientId: taker, doctorId, specialtyId, serviceId, date: day, startTime: '10:40', status: 'confirmed' } })
  assert.equal(refused.status, 409)
  assert.deepEqual((await request(`/appointments/availability?doctorId=${doctorId}&date=${day}&serviceId=${serviceId}`, desk)).json.data, [])
  assert.equal((await request(`/appointments/${first.id}/status`, { method: 'PATCH', ...desk, body: { status: 'confirmed' } })).status, 409)
  // Nor through the edit form, with the same day and time.
  assert.equal((await request(`/appointments/${first.id}`, { method: 'PATCH', ...desk, body: { status: 'confirmed' } })).status, 409)
  assert.equal((await request(`/appointments/${first.id}`, owner)).json.data.status, 'cancelled')

  // Who may take each day back: the clinician their own, the owner anyone's, the desk only
  // a clinician with no login (who could never do it themselves).
  const canUndo = async (who) => Object.fromEntries((await request('/appointments/days-off', who)).json.data.map((item) => [item.doctorId, item.canUndo]))
  assert.deepEqual(await canUndo(doctor), { [doctorId]: true })
  assert.deepEqual(await canUndo(owner), { [doctorId]: true, [other]: true })
  assert.deepEqual(await canUndo(desk), { [doctorId]: false, [other]: true })

  // Only the clinician takes their day off back; then the day opens again.
  assert.equal((await request('/appointments/day-off/undo', { method: 'POST', ...desk, body: { doctorId, date: day } })).status, 403)
  assert.equal((await request('/appointments/day-off/undo', { method: 'POST', ...doctor, body: { doctorId: other, date: day } })).status, 403)
  const undo = await request('/appointments/day-off/undo', { method: 'POST', ...doctor, body: { doctorId, date: day } })
  assert.equal(undo.status, 200)
  assert.deepEqual(undo.json.data, { restored: 2, kept: 0, retry: 0 })
  assert.equal((await request(`/appointments/${second.id}`, owner)).json.data.status, 'confirmed')
  assert.equal((await request(`/appointments/${third.id}`, owner)).json.data.status, 'confirmed')
  assert.equal((await request(`/public/visits/${second.visitToken}`)).json.data.visit.doctorOff, false)
  assert.equal((await request('/appointments', { method: 'POST', ...desk, body: { patientId: taker, doctorId, specialtyId, serviceId, date: day, startTime: '10:00', status: 'confirmed' } })).status, 201)
  const back = (await request('/notifications', desk)).json.data.filter((item) => item.type === 'doctor-back')
  assert.equal(back.length, 1)
  assert.equal(back[0].count, 2)

  // The desk closes the list and it is gone.
  const left = (await request('/appointments/absences', desk)).json.data
  assert.ok(left.length > 0)
  const closed = await request('/appointments/absences/close', { method: 'POST', ...desk, body: { ids: left.map((item) => item.id) } })
  assert.equal(closed.json.data.closed, left.length)
  assert.equal((await request('/appointments/absences', desk)).json.data.length, 0)

  // The desk takes back the day of the clinician with no login; their visit comes back.
  const deskUndo = await request('/appointments/day-off/undo', { method: 'POST', ...desk, body: { doctorId: other, date: day } })
  assert.equal(deskUndo.status, 200)
  assert.deepEqual(deskUndo.json.data, { restored: 1, kept: 0, retry: 0 })
  assert.equal((await request(`/appointments/${othersVisit.id}`, owner)).json.data.status, 'confirmed')
  assert.deepEqual((await request('/appointments/days-off', desk)).json.data, [])
})

test('calling off and taking back a day: past times, visits set straight to arrived, a time booked meanwhile, two take-backs at once', async () => {
  const { owner, desk, doctor, specialtyId, serviceId, doctorId, addPatient } = await setUpClinic('keptday', 6)
  const day = workday(6)
  const book = async (patientId, date, startTime) => {
    const created = await request('/appointments', { method: 'POST', ...owner, body: { patientId, doctorId, specialtyId, serviceId, date, startTime, status: 'confirmed' } })
    assert.equal(created.status, 201, JSON.stringify(created.json))
    return created.json.data
  }
  const a = await book(await addPatient('Rana', '+201000000610'), day, '10:00')
  const c = await book(await addPatient('Sara', '+201000000611'), day, '11:00')

  // A day that has passed can't be called off.
  assert.equal((await request('/appointments/day-off', { method: 'POST', ...desk, body: { doctorId, date: addDays(clinicToday('Africa/Cairo'), -1) } })).status, 400)
  // Nor taken back.
  assert.equal((await request('/appointments/day-off/undo', { method: 'POST', ...doctor, body: { doctorId, date: addDays(clinicToday('Africa/Cairo'), -1) } })).status, 400)

  const off = await request('/appointments/day-off', { method: 'POST', ...doctor, body: { doctorId, date: day } })
  assert.equal(off.json.data.cancelled, 2)
  // A cancelled visit can't be set straight to arrived on the called-off day either.
  assert.equal((await request(`/appointments/${a.id}/status`, { method: 'PATCH', ...owner, body: { status: 'arrived' } })).status, 409)
  assert.equal((await request(`/appointments/${a.id}`, { method: 'PATCH', ...owner, body: { status: 'arrived' } })).status, 409)

  // Another visit ends up at a's time (booking that day is refused, so it is moved there directly).
  const b = await book(await addPatient('Tala', '+201000000612'), workdayAfter(day), '10:00')
  const appointments = mongoose.connection.collection('appointments')
  const aSaved = await appointments.findOne({ _id: new mongoose.Types.ObjectId(a.id) })
  await appointments.updateOne({ _id: new mongoose.Types.ObjectId(b.id) }, { $set: { date: day, startAt: aSaved.startAt, endAt: aSaved.endAt } })

  // Two take-backs at once bring each visit back once: c comes back, a stays cancelled.
  const undo = () => request('/appointments/day-off/undo', { method: 'POST', ...doctor, body: { doctorId, date: day } })
  const results = await Promise.all([undo(), undo()])
  assert.deepEqual(results.map((item) => item.status), [200, 200])
  assert.equal(results.reduce((sum, item) => sum + item.json.data.restored, 0), 1)
  assert.equal(results.reduce((sum, item) => sum + item.json.data.kept, 0), 1)
  assert.equal((await request(`/appointments/${c.id}`, owner)).json.data.status, 'confirmed')
  assert.equal((await request(`/appointments/${a.id}`, owner)).json.data.status, 'cancelled')
  const back = (await request('/notifications', desk)).json.data.filter((item) => item.type === 'doctor-back')
  assert.equal(back.length, 1)
  // The day is no longer called off, but the desk still has a's patient to message.
  assert.deepEqual((await request('/appointments/days-off', doctor)).json.data, [])
  assert.ok((await request('/appointments/absences', desk)).json.data.some((item) => item.id === a.id))

  // A visit busy for a moment when its day is taken back isn't lost: the day stays listed
  // and taking it back again brings the visit back.
  const d = await book(await addPatient('Wafa', '+201000000615'), workdayAfter(day), '10:00')
  const dDay = d.date
  assert.equal((await request('/appointments/day-off', { method: 'POST', ...doctor, body: { doctorId, date: dDay } })).json.data.cancelled, 1)
  const dId = new mongoose.Types.ObjectId(d.id)
  await appointments.updateOne({ _id: dId }, { $set: { changeLockUntil: new Date(Date.now() + 60_000) } })
  const busy = await request('/appointments/day-off/undo', { method: 'POST', ...doctor, body: { doctorId, date: dDay } })
  assert.deepEqual(busy.json.data, { restored: 0, kept: 0, retry: 1 })
  assert.deepEqual((await request('/appointments/days-off', doctor)).json.data.map((item) => item.date), [dDay])
  await appointments.updateOne({ _id: dId }, { $set: { changeLockUntil: null } })
  const again = await request('/appointments/day-off/undo', { method: 'POST', ...doctor, body: { doctorId, date: dDay } })
  assert.deepEqual(again.json.data, { restored: 1, kept: 0, retry: 0 })
  assert.equal((await request(`/appointments/${d.id}`, owner)).json.data.status, 'confirmed')

  // Calling off today leaves visits whose time has gone (outside the first and last half hour of the day).
  const today = clinicToday('Africa/Cairo')
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
  if (time > '00:30' && time < '23:00') {
    const early = await book(await addPatient('Uma', '+201000000613'), today, '00:00')
    const late = await book(await addPatient('Vera', '+201000000614'), today, '23:30')
    assert.equal((await request(`/appointments/day-off?date=${today}`, doctor)).json.data.open, 1)
    const todayOff = await request('/appointments/day-off', { method: 'POST', ...doctor, body: { doctorId, date: today } })
    assert.equal(todayOff.json.data.cancelled, 1)
    assert.equal((await request(`/appointments/${early.id}`, owner)).json.data.status, 'confirmed')
    assert.equal((await request(`/appointments/${late.id}`, owner)).json.data.status, 'cancelled')
  }
})
