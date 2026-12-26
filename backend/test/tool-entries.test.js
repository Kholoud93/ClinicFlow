import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database, so it never races the other suites.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-tool-entries$2')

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

test('specialty tool records: vitals, pregnancy, surgery, body map and casts, eye, laser, physio, vaccinations', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Entries Owner', email: 'entries-owner@example.com', phone: '+201000000800', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Entries Clinic', slug: 'entries-clinic', type: 'general', phone: '+201000000801', email: 'entries@clinic.test', address: 'Street 80', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: `Entries ${role}`, email, phone, role, status: 'active', password: 'password123' } })).status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const desk = await addStaff('receptionist', 'desk@entries.test', '+201000000802')
  const doctor = await addStaff('doctor', 'doctor@entries.test', '+201000000803')
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal', department: 'general' } })).json.data.id
  await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Mona', lastName: 'Ali', specialtyId, email: 'doctor@entries.test', phone: '+201000000804' } })
  const patientId = (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Salma', lastName: 'Test', phone: '+201000000805', dateOfBirth: '1990-01-10', gender: 'female' },
  })).json.data.id
  // Drug allergies are kept on the patient file.
  const allergic = await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { allergies: 'Penicillin، سلفا' } })
  assert.equal(allergic.status, 200)
  assert.equal(allergic.json.data.allergies, 'Penicillin، سلفا')

  const add = (body, who = owner) => request('/specialty-tools/entries', { method: 'POST', ...who, body: { patientId, takenOn: '2026-11-01', ...body } })

  // Off until switched on.
  assert.equal((await add({ tool: 'vitals', kind: 'reading', data: { systolic: 120 } })).status, 403)
  const on = await request('/clinics/current', { method: 'PATCH', ...owner, body: { specialtyTools: ['vitals', 'pregnancy', 'surgery', 'body', 'eye', 'laser', 'physio', 'heart', 'neuro', 'nutrition'] } })
  assert.equal(on.status, 200)

  // ---- Vitals ----
  assert.equal((await add({ tool: 'vitals', kind: 'reading', data: {} })).status, 400)
  assert.equal((await add({ tool: 'vitals', kind: 'reading', data: { systolic: 400 } })).status, 400)
  const labs = await add({ tool: 'vitals', kind: 'reading', data: { creatinine: 1.6, alt: 55, tsh: 2.1, hemoglobin: 12.4 } })
  assert.equal(labs.status, 201)
  assert.equal(labs.json.data.data.creatinine, 1.6)
  assert.equal((await add({ tool: 'vitals', kind: 'reading', data: { creatinine: 40 } })).status, 400)
  assert.equal((await request(`/specialty-tools/entries/${labs.json.data.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await add({ tool: 'vitals', kind: 'nonsense', data: { systolic: 120 } })).status, 400)
  const reading = await add({ tool: 'vitals', kind: 'reading', data: { systolic: 150, diastolic: 95, sugarFasting: 130, extra: 'dropped' } })
  assert.equal(reading.status, 201)
  assert.equal(reading.json.data.data.systolic, 150)
  assert.equal(reading.json.data.data.extra, undefined)
  assert.equal(reading.json.data.recordedByName, 'Entries Owner')
  // Clinical data: the front desk can't read it, and a doctor outside the care team can't find the patient.
  assert.equal((await request(`/specialty-tools/entries?tool=vitals&patientId=${patientId}`, desk)).status, 403)
  assert.equal((await request(`/specialty-tools/entries?tool=vitals&patientId=${patientId}`, doctor)).status, 404)
  assert.equal((await request(`/specialty-tools/entries/${reading.json.data.id}`, { method: 'DELETE', ...doctor })).status, 404)

  // ---- Pregnancy and its visits ----
  const pregnancy = await add({ tool: 'pregnancy', kind: 'pregnancy', data: { lmp: '2026-06-01', gravida: 2, para: 1, bloodGroup: 'O-' } })
  assert.equal(pregnancy.status, 201)
  assert.equal(pregnancy.json.data.data.status, 'ongoing')
  assert.equal((await add({ tool: 'pregnancy', kind: 'visit', data: { fetalHeartRate: 140 } })).status, 400)
  assert.equal((await add({ tool: 'pregnancy', kind: 'visit', parentId: reading.json.data.id, data: { fetalHeartRate: 140 } })).status, 400)
  const visit = await add({ tool: 'pregnancy', kind: 'visit', parentId: pregnancy.json.data.id, data: { fetalHeartRate: 140, weightKg: 70, presentation: 'cephalic' } })
  assert.equal(visit.status, 201)
  assert.equal(visit.json.data.parentId, pregnancy.json.data.id)
  const marked = await request(`/specialty-tools/entries/${pregnancy.json.data.id}`, {
    method: 'PATCH',
    ...owner,
    body: { data: { ...pregnancy.json.data.data, doneMilestones: ['nt-scan'] } },
  })
  assert.equal(marked.status, 200)
  assert.deepEqual(marked.json.data.data.doneMilestones, ['nt-scan'])
  // Removing the pregnancy takes its visits with it.
  assert.equal((await request(`/specialty-tools/entries/${pregnancy.json.data.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request(`/specialty-tools/entries?tool=pregnancy&patientId=${patientId}`, owner)).json.data.length, 0)

  // ---- Surgery, casts and the front desk's due list ----
  const today = clinicToday('Africa/Cairo')
  assert.equal((await add({ tool: 'surgery', kind: 'operation', data: { name: 'Hernia repair', cost: 1000, deposit: 2000 } })).status, 400)
  const operation = await add({ tool: 'surgery', kind: 'operation', takenOn: addDays(today, 3), data: { name: 'Hernia repair', hospital: 'Nile Hospital', time: '09:30', cost: 20000, deposit: 5000 } })
  assert.equal(operation.status, 201)
  assert.equal(operation.json.data.data.checklist.consent, false)
  const doneOp = await add({ tool: 'surgery', kind: 'operation', takenOn: addDays(today, -5), data: { name: 'Appendectomy', status: 'done', stitchesOn: addDays(today, 2) } })
  const cast = await add({ tool: 'body', kind: 'cast', data: { area: 'Left wrist', removeOn: addDays(today, 1) } })
  await add({ tool: 'body', kind: 'cast', data: { area: 'Right ankle', removeOn: addDays(today, 30) } })
  assert.equal((await add({ tool: 'body', kind: 'mark', data: { view: 'front', x: 40, y: 30, label: 'Knee pain' } })).status, 201)
  assert.equal((await add({ tool: 'body', kind: 'mark', data: { view: 'side', x: 40, y: 30, label: 'x' } })).status, 400)

  const due = await request('/specialty-tools/due', desk)
  assert.equal(due.status, 200)
  assert.deepEqual(due.json.data.map((item) => [item.type, item.label]), [['cast', 'Left wrist'], ['stitches', 'Appendectomy'], ['surgery', 'Hernia repair']])
  assert.equal(due.json.data[0].patient.name, 'Salma Test')
  assert.equal(due.json.data[2].hospital, 'Nile Hospital')
  // A doctor outside the care team sees none of them.
  assert.equal((await request('/specialty-tools/due', doctor)).json.data.length, 0)
  // Taking the cast off and the stitches out clears them from the list.
  await request(`/specialty-tools/entries/${cast.json.data.id}`, { method: 'PATCH', ...owner, body: { data: { ...cast.json.data.data, removedOn: today } } })
  await request(`/specialty-tools/entries/${doneOp.json.data.id}`, { method: 'PATCH', ...owner, body: { data: { ...doneOp.json.data.data, stitchesRemoved: true } } })
  assert.deepEqual((await request('/specialty-tools/due', desk)).json.data.map((item) => item.type), ['surgery'])

  // ---- Obstetrics and gynecology: biometry, the cycle, contraception, Pap smears and the desk's reminders ----
  const ntLmp = addDays(today, 3 - 77) // the NT scan window (week 11) opens in 3 days
  const ob = await add({ tool: 'pregnancy', kind: 'pregnancy', takenOn: ntLmp, data: { lmp: ntLmp, bloodGroup: 'A+', doneMilestones: ['dating'] } })
  assert.equal(ob.status, 201)
  const scan = await add({ tool: 'pregnancy', kind: 'visit', parentId: ob.json.data.id, data: { bpdMm: 76, hcMm: 280, acMm: 260, flMm: 57, afiCm: 14 } })
  assert.equal(scan.status, 201)
  assert.equal(scan.json.data.data.acMm, 260)
  assert.equal((await add({ tool: 'pregnancy', kind: 'visit', parentId: ob.json.data.id, data: { flMm: 200 } })).status, 400)
  const eddLmp = addDays(today, 2 - 280) // due in 2 days
  assert.equal((await add({ tool: 'pregnancy', kind: 'pregnancy', takenOn: eddLmp, data: { lmp: eddLmp } })).status, 201)
  const cycle = await add({ tool: 'pregnancy', kind: 'cycle', data: { cycleDays: 28, periodDays: 5, pattern: 'regular', flow: 'heavy', painful: true } })
  assert.equal(cycle.status, 201)
  assert.equal(cycle.json.data.data.lmp, '')
  assert.equal((await add({ tool: 'pregnancy', kind: 'cycle', data: { pattern: 'sometimes' } })).status, 400)
  assert.equal((await add({ tool: 'pregnancy', kind: 'contraception', data: { method: 'ring' } })).status, 400)
  const iud = await add({ tool: 'pregnancy', kind: 'contraception', takenOn: addDays(today, -3650), data: { method: 'iud-copper', changeOn: addDays(today, 5) } })
  assert.equal(iud.status, 201)
  assert.equal(iud.json.data.data.removedOn, '')
  assert.equal((await add({ tool: 'pregnancy', kind: 'pap', takenOn: addDays(today, -1100), data: { result: 'normal', nextOn: addDays(today, -4) } })).status, 201)
  assert.equal((await add({ tool: 'pregnancy', kind: 'pap', data: { result: 'bad' } })).status, 400)

  const obDue = await request('/specialty-tools/due', desk)
  assert.deepEqual(obDue.json.data.map((item) => item.type).sort(), ['contraception', 'edd', 'milestone', 'pap', 'surgery'])
  assert.equal(obDue.json.data.find((item) => item.type === 'milestone').label, 'nt')
  assert.equal(obDue.json.data.find((item) => item.type === 'contraception').label, 'iud-copper')
  assert.equal(obDue.json.data[0].type, 'pap')
  // A newer smear replaces the old date; a removed IUD and a done check need no reminder.
  assert.equal((await add({ tool: 'pregnancy', kind: 'pap', takenOn: today, data: { result: 'normal', hpv: 'negative', nextOn: addDays(today, 1095) } })).status, 201)
  await request(`/specialty-tools/entries/${iud.json.data.id}`, { method: 'PATCH', ...owner, body: { data: { ...iud.json.data.data, removedOn: today } } })
  await request(`/specialty-tools/entries/${ob.json.data.id}`, { method: 'PATCH', ...owner, body: { data: { ...ob.json.data.data, doneMilestones: ['dating', 'nt'] } } })
  assert.deepEqual((await request('/specialty-tools/due', desk)).json.data.map((item) => item.type).sort(), ['edd', 'surgery'])
  assert.equal((await request('/specialty-tools/due', doctor)).json.data.length, 0)

  // ---- Eye, laser, physio ----
  assert.equal((await add({ tool: 'eye', kind: 'exam', data: {} })).status, 400)
  const exam = await add({ tool: 'eye', kind: 'exam', data: { vaRight: '6/9', iopRight: 24, right: { sph: -1.25, cyl: -0.5, axis: 180 }, pd: 62 } })
  assert.equal(exam.status, 201)
  assert.equal(exam.json.data.data.right.axis, 180)
  assert.equal((await add({ tool: 'eye', kind: 'exam', data: { right: { axis: 200 } } })).status, 400)
  assert.equal((await add({ tool: 'laser', kind: 'session', data: { area: 'Legs', fluence: 18, spotMm: 12, skinType: 'III' } })).status, 201)
  assert.equal((await add({ tool: 'laser', kind: 'session', data: { fluence: 18 } })).status, 400)
  assert.equal((await add({ tool: 'physio', kind: 'session', data: { painScore: 11 } })).status, 400)
  assert.equal((await add({ tool: 'physio', kind: 'session', data: { painScore: 6, joint: 'Knee', movement: 'Flexion', rangeDeg: 95 } })).status, 201)

  assert.equal((await add({ tool: 'nutrition', kind: 'visit', data: {} })).status, 400)
  assert.equal((await add({ tool: 'nutrition', kind: 'visit', data: { calories: 200 } })).status, 400)
  assert.equal((await add({ tool: 'nutrition', kind: 'visit', data: { fatPercent: 80 } })).status, 400)
  const diet = await add({ tool: 'nutrition', kind: 'visit', data: { goal: 'lose', calories: 1600, proteinG: 90, fatPercent: 34.5, meals: 'Breakfast yogurt' } })
  assert.equal(diet.status, 201)
  assert.equal(diet.json.data.data.goal, 'lose')
  assert.equal(diet.json.data.data.calories, 1600)
  assert.equal(diet.json.data.data.fatPercent, 34.5)

  // ---- Heart: ECG and echo ----
  assert.equal((await add({ tool: 'heart', kind: 'ecg', data: {} })).status, 400)
  assert.equal((await add({ tool: 'heart', kind: 'ecg', data: { rate: 400 } })).status, 400)
  const ecg = await add({ tool: 'heart', kind: 'ecg', data: { rhythm: 'sinus', rate: 72, qtcMs: 430, st: 'normal', finding: 'No ischemic changes' } })
  assert.equal(ecg.status, 201)
  assert.equal(ecg.json.data.data.rhythm, 'sinus')
  assert.equal(ecg.json.data.data.rate, 72)
  assert.equal((await add({ tool: 'heart', kind: 'echo', data: { ef: 90 } })).status, 400)
  const echo = await add({ tool: 'heart', kind: 'echo', data: { ef: 55, lvidd: 48, wall: 'normal', effusion: 'none', valves: 'Mild MR' } })
  assert.equal(echo.status, 201)
  assert.equal(echo.json.data.data.ef, 55)
  // INR for patients on blood thinners, with the next test on the desk's list.
  assert.equal((await add({ tool: 'heart', kind: 'inr', data: {} })).status, 400)
  assert.equal((await add({ tool: 'heart', kind: 'inr', data: { inr: 20 } })).status, 400)
  assert.equal((await add({ tool: 'heart', kind: 'inr', data: { inr: 2.4, targetLow: 3, targetHigh: 2 } })).status, 400)
  const inr = await add({ tool: 'heart', kind: 'inr', takenOn: addDays(today, -25), data: { inr: 3.8, targetLow: 2.5, targetHigh: 3.5, drug: 'warfarin', weeklyDoseMg: 35, nextOn: addDays(today, 3) } })
  assert.equal(inr.status, 201)
  assert.deepEqual([inr.json.data.data.targetLow, inr.json.data.data.drug], [2.5, 'warfarin'])
  const inrDueTypes = async () => (await request('/specialty-tools/due', desk)).json.data.filter((item) => item.type === 'inr')
  assert.deepEqual((await inrDueTypes()).map((item) => item.date), [addDays(today, 3)])
  // A newer reading replaces the older one's date.
  const newer = await add({ tool: 'heart', kind: 'inr', takenOn: today, data: { inr: 2.1, nextOn: addDays(today, 28) } })
  assert.equal(newer.json.data.data.targetHigh, 3)
  assert.equal((await inrDueTypes()).length, 0)

  // ---- Neurology ----
  assert.equal((await add({ tool: 'neuro', kind: 'exam', data: {} })).status, 400)
  assert.equal((await add({ tool: 'neuro', kind: 'exam', data: { gcs: 2 } })).status, 400)
  const neuroExam = await add({ tool: 'neuro', kind: 'exam', data: { consciousness: 'alert', gcs: 15, powerRight: 5, powerLeft: 4, gait: 'normal' } })
  assert.equal(neuroExam.status, 201)
  assert.equal(neuroExam.json.data.data.gcs, 15)
  assert.equal((await add({ tool: 'neuro', kind: 'seizure', data: {} })).status, 400)
  assert.equal((await add({ tool: 'neuro', kind: 'seizure', data: { type: 'focal', durationMin: 2 } })).status, 201)
  assert.equal((await add({ tool: 'neuro', kind: 'headache', data: { score: 11 } })).status, 400)
  const headache = await add({ tool: 'neuro', kind: 'headache', data: { score: 6, quality: 'throbbing', aura: true, site: 'Left' } })
  assert.equal(headache.status, 201)
  assert.equal(headache.json.data.data.aura, true)
  assert.equal((await add({ tool: 'neuro', kind: 'stroke', data: {} })).status, 400)
  assert.equal((await add({ tool: 'neuro', kind: 'stroke', data: { nihss: 4, side: 'left' } })).status, 201)
  assert.equal((await add({ tool: 'neuro', kind: 'stroke', data: { nihss: 50 } })).status, 400)
  assert.equal((await add({ tool: 'neuro', kind: 'eeg', data: {} })).status, 400)
  assert.equal((await add({ tool: 'neuro', kind: 'eeg', data: { result: 'normal' } })).status, 201)

  // ---- Vaccinations (part of the growth tool) ----
  assert.equal((await add({ tool: 'growth', kind: 'vaccine', data: { vaccine: 'bcg' } })).status, 403)
  await request('/clinics/current', { method: 'PATCH', ...owner, body: { specialtyTools: ['vitals', 'pregnancy', 'surgery', 'body', 'eye', 'laser', 'physio', 'growth'] } })
  assert.equal((await add({ tool: 'growth', kind: 'vaccine', data: {} })).status, 400)
  const dose = await add({ tool: 'growth', kind: 'vaccine', data: { vaccine: 'penta1', batch: 'B-12' } })
  assert.equal(dose.status, 201)
  assert.deepEqual(dose.json.data.data, { vaccine: 'penta1', extra: false, batch: 'B-12', notes: '' })
  assert.equal((await add({ tool: 'growth', kind: 'vaccine', data: { vaccine: 'Rotavirus', extra: true } })).status, 201)
  const doses = await request(`/specialty-tools/entries?tool=growth&patientId=${patientId}`, owner)
  assert.deepEqual(doses.json.data.map((item) => item.data.vaccine), ['penta1', 'Rotavirus'])

  // Each tool lists only its own records, oldest first; switching a tool off hides it.
  const bodyList = await request(`/specialty-tools/entries?tool=body&patientId=${patientId}`, owner)
  assert.deepEqual(bodyList.json.data.map((item) => item.kind).sort(), ['cast', 'cast', 'mark'])
  await request('/clinics/current', { method: 'PATCH', ...owner, body: { specialtyTools: ['vitals'] } })
  assert.equal((await request(`/specialty-tools/entries?tool=eye&patientId=${patientId}`, owner)).status, 403)
  assert.equal((await request(`/specialty-tools/entries?tool=heart&patientId=${patientId}`, owner)).status, 403)
  assert.equal((await request(`/specialty-tools/entries?tool=neuro&patientId=${patientId}`, owner)).status, 403)
  assert.equal((await request(`/specialty-tools/entries?tool=nutrition&patientId=${patientId}`, owner)).status, 403)
  assert.equal((await request(`/specialty-tools/entries?tool=growth&patientId=${patientId}`, owner)).status, 403)
  assert.equal((await request(`/specialty-tools/entries/${exam.json.data.id}`, { method: 'DELETE', ...owner })).status, 403)
  assert.equal((await request('/specialty-tools/due', desk)).json.data.length, 0)

  const audit = await request('/audit-logs?limit=100', owner)
  if (audit.status === 200) {
    assert.ok(audit.json.data.some((item) => item.action === 'tool.create'))
  }
})
