/**
 * Creates a demo clinic to show Eyadix to clinics: a multi-specialty centre
 * with doctors, patients, a few weeks of visits, invoices, payments, expenses
 * and visit notes. Everything is made up.
 *
 * It works through the public API, like a new clinic signing up, so it only
 * ever creates its own clinic and touches nothing else. It stops if the demo
 * email is already registered.
 *
 * Usage:
 *   DEMO_PASSWORD='...' node src/scripts/create-demo.js [apiBase]
 *   DEMO_EMAIL, DEMO_RECEPTION_EMAIL and DEMO_SLUG are optional.
 *   apiBase defaults to https://api.eyadix.app/api/v1
 */

import { pathToFileURL } from 'node:url'
import { SPECIALTY_TOOLS } from '../modules/specialty-tools/specialty-tools.constants.js'

const TIMEZONE = 'Africa/Cairo'

let API = ''
let calls = 0
let waits = 0
async function call(path, { method = 'GET', token, clinicId, body } = {}) {
  calls += 1
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (clinicId) headers['X-Clinic-Id'] = clinicId
  const response = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  if (response.status === 429 && waits < 2) {
    // The API allows 500 requests per 15 minutes from one address: wait for the window to reset.
    waits += 1
    const seconds = Number(response.headers.get('ratelimit-reset')) || 60
    console.log(`Rate limited; waiting ${seconds}s`)
    await new Promise((resolve) => setTimeout(resolve, (seconds + 2) * 1000))
    calls -= 1
    return call(path, { method, token, clinicId, body })
  }
  const json = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = json?.errors ? ` ${JSON.stringify(json.errors)}` : ''
    throw new Error(`${method} ${path} -> ${response.status} ${json?.message ?? ''}${detail}`)
  }
  return json.data
}

// ---- Dates in Cairo ---------------------------------------------------------

function cairoToday() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  return new Date(`${parts}T00:00:00Z`)
}
let TODAY = cairoToday()
const day = (offset) => new Date(TODAY.getTime() + offset * 86_400_000)
const iso = (date) => date.toISOString().slice(0, 10)
const weekday = (date) => date.getUTCDay() // 0 Sunday ... 5 Friday
const pad = (value) => String(value).padStart(2, '0')
const hhmm = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

// A steady, repeatable "random" so every run builds the same clinic.
let seed = 7
function rand() {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}
const pick = (list) => list[Math.floor(rand() * list.length)]

// ---- The clinic -----------------------------------------------------------

const WORKING_HOURS = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ day: d, enabled: d !== 5, start: '10:00', end: '22:00' }))

const SPECIALTIES = [
  {
    key: 'internal',
    name: 'الباطنة',
    services: [
      { key: 'visit', name: 'كشف باطنة', durationMinutes: 20, price: 400 },
      { key: 'follow', name: 'متابعة باطنة', durationMinutes: 15, price: 200 },
    ],
  },
  {
    key: 'kids',
    name: 'الأطفال',
    services: [
      { key: 'visit', name: 'كشف أطفال', durationMinutes: 20, price: 350 },
      { key: 'follow', name: 'متابعة أطفال', durationMinutes: 15, price: 200 },
    ],
  },
  {
    key: 'derma',
    name: 'الجلدية والتجميل',
    services: [
      { key: 'visit', name: 'كشف جلدية', durationMinutes: 20, price: 450 },
      { key: 'laser', name: 'جلسة ليزر', durationMinutes: 45, price: 900 },
    ],
  },
  {
    key: 'dental',
    name: 'الأسنان',
    services: [
      { key: 'visit', name: 'كشف أسنان', durationMinutes: 20, price: 300 },
      { key: 'cleaning', name: 'تنظيف جير', durationMinutes: 30, price: 600 },
      { key: 'filling', name: 'حشو عصب', durationMinutes: 60, price: 1500 },
    ],
  },
]

// Who and what the clinic is called. The public demo (on the login page) gets its own
// names, so it never looks like the demo clinic shown in sales meetings.
const VARIANTS = {
  default: {
    clinic: { name: 'مجمّع عيادات الشفاء', description: 'مجمّع عيادات تجريبي لعرض Eyadix: باطنة وأطفال وجلدية وأسنان.', address: 'شارع التسعين، التجمع الخامس', city: 'القاهرة' },
    owner: 'د. أحمد سامي',
    reception: 'سارة محمود',
    doctors: { internal: ['أحمد', 'سامي'], kids: ['منى', 'الشريف'], derma: ['ريم', 'عادل'], dental: ['كريم', 'فوزي'] },
  },
  public: {
    clinic: { name: 'مركز الحياة الطبي (تجريبي)', description: 'عيادة تجريبية مفتوحة لتجربة Eyadix: باطنة وأطفال وجلدية وأسنان. كل البيانات وهمية.', address: 'شارع مصدق، الدقي', city: 'الجيزة' },
    owner: 'د. خالد منصور',
    reception: 'نهى عبد الله',
    doctors: { internal: ['خالد', 'منصور'], kids: ['هبة', 'رشدي'], derma: ['دينا', 'فاروق'], dental: ['شريف', 'نبيل'] },
  },
}

const doctorList = (EMAIL) => [
  { key: 'internal', firstName: 'أحمد', lastName: 'سامي', email: EMAIL, phone: '01000000010', years: 15, bio: 'استشاري الباطنة والسكر والضغط.' },
  { key: 'kids', firstName: 'منى', lastName: 'الشريف', email: 'mona.demo@example.com', phone: '01000000011', years: 11, bio: 'أخصائية طب الأطفال وحديثي الولادة.' },
  { key: 'derma', firstName: 'ريم', lastName: 'عادل', email: 'reem.demo@example.com', phone: '01000000012', years: 9, bio: 'أخصائية الجلدية والليزر والتجميل.' },
  { key: 'dental', firstName: 'كريم', lastName: 'فوزي', email: 'karim.demo@example.com', phone: '01000000013', years: 12, bio: 'أخصائي علاج الجذور والتجميل.' },
]

const PATIENTS = [
  ['محمد', 'عبد الرحمن', 'male', '1984-03-12'], ['فاطمة', 'حسن', 'female', '1990-07-21'],
  ['يوسف', 'إبراهيم', 'male', '2018-02-03'], ['مريم', 'خالد', 'female', '1996-11-09'],
  ['عمر', 'مصطفى', 'male', '1979-05-30'], ['نور', 'أحمد', 'female', '2001-01-17'],
  ['حسين', 'علي', 'male', '1968-09-02'], ['سلمى', 'طارق', 'female', '2016-06-25'],
  ['خالد', 'محمود', 'male', '1988-12-14'], ['هدى', 'سعيد', 'female', '1975-04-08'],
  ['آدم', 'شريف', 'male', '2020-10-11'], ['ياسمين', 'وليد', 'female', '1993-08-19'],
  ['طارق', 'عادل', 'male', '1982-02-27'], ['رنا', 'جمال', 'female', '1999-03-05'],
  ['مالك', 'حازم', 'male', '2015-12-01'], ['دينا', 'فاروق', 'female', '1987-06-13'],
  ['سيف', 'الدين نبيل', 'male', '1995-09-29'], ['ليلى', 'منصور', 'female', '1970-01-23'],
  ['إياد', 'رامي', 'male', '2019-04-16'], ['منة', 'الله سامح', 'female', '2003-07-07'],
  ['كريم', 'عزت', 'male', '1991-10-31'], ['شيماء', 'رضا', 'female', '1985-05-18'],
  ['أنس', 'ماهر', 'male', '2012-08-22'], ['جنى', 'هشام', 'female', '2017-11-28'],
]

const KIDS_AGE = (dob) => Number(dob.slice(0, 4)) >= 2010

// [FDI tooth, status, note]
const DENTAL_CHART = [
  [16, 'root-canal', 'علاج عصب من سنة'],
  [26, 'filled', 'حشو كومبوزيت'],
  [36, 'caries', 'تسوس على السطح الماضغ'],
  [46, 'crown', 'تاج زيركون'],
  [38, 'extract', 'ضرس عقل مدفون'],
]

const NOTES = [
  { reason: 'صداع وارتفاع في الضغط', diagnosis: 'ارتفاع ضغط الدم', treatment: 'تعديل جرعة دواء الضغط، وتقليل الملح، ومتابعة بعد أسبوعين.' },
  { reason: 'متابعة سكر', diagnosis: 'سكر من النوع الثاني', treatment: 'الاستمرار على العلاج، وتحليل سكر تراكمي بعد 3 شهور.' },
  { reason: 'ألم في المعدة وحموضة', diagnosis: 'التهاب المعدة', treatment: 'مضاد للحموضة لمدة أسبوعين، والابتعاد عن الأكل الحار.' },
  { reason: 'كحة وسخونية', diagnosis: 'التهاب الشعب الهوائية', treatment: 'مضاد حيوي 5 أيام، وخافض حرارة، وراحة.' },
  { reason: 'إرهاق وتعب عام', diagnosis: 'أنيميا نقص الحديد', treatment: 'مكمل حديد يومي، وتحليل صورة دم بعد شهر.' },
]

const EXPENSES = [
  { category: 'rent', description: 'إيجار المقر', amount: 18000 },
  { category: 'salaries', description: 'مرتبات الريسبشن والتمريض', amount: 24000 },
  { category: 'utilities', description: 'كهرباء ومياه وإنترنت', amount: 2100 },
  { category: 'supplies', description: 'مستلزمات طبية وخامات أسنان', amount: 4800 },
  { category: 'marketing', description: 'إعلانات فيسبوك', amount: 2500 },
]

// ---- Build -------------------------------------------------------------------

/** Builds the demo clinic through the API at `api` and returns a short summary. */
export async function createDemo({ variant = 'default', api, email = 'demo@eyadix.app', receptionEmail = 'demo-reception@eyadix.app', doctorEmail = null, password, slug = 'eyadix-demo' }) {
  if (!password || password.length < 8) throw new Error('The demo password needs 8 characters or more.')
  API = api.replace(/\/$/, '')
  calls = 0
  waits = 0
  seed = 7
  TODAY = cairoToday()
  const EMAIL = email
  const RECEPTION_EMAIL = receptionEmail
  const PASSWORD = password
  const SLUG = slug
  // With doctorEmail, the paediatrician gets her own sign-in too.
  const NAMES = VARIANTS[variant] ?? VARIANTS.default
  const DOCTORS = doctorList(EMAIL).map((doctor) => {
    const [firstName, lastName] = NAMES.doctors[doctor.key]
    return { ...doctor, firstName, lastName, ...(doctor.key === 'kids' && doctorEmail ? { email: doctorEmail } : {}) }
  })
  const kids = DOCTORS.find((doctor) => doctor.key === 'kids')

  const registered = await call('/auth/register', {
    method: 'POST',
    body: { fullName: NAMES.owner, email: EMAIL, phone: '01000000001', password: PASSWORD },
  })
  const owner = { token: registered.token }
  const created = await call('/clinics', {
    method: 'POST',
    ...owner,
    body: {
      name: NAMES.clinic.name,
      slug: SLUG,
      type: 'general',
      description: NAMES.clinic.description,
      phone: '01000000002',
      email: EMAIL,
      address: NAMES.clinic.address,
      city: NAMES.clinic.city,
      country: 'Egypt',
      timezone: TIMEZONE,
      workingHours: WORKING_HOURS,
    },
  })
  owner.clinicId = created.clinic.id
  // Demo patients have no email, and the demo should never message anyone.
  // Every specialty tool is switched on, so visitors can try them all.
  await call('/clinics/current', {
    method: 'PATCH',
    ...owner,
    body: { reminders: { enabled: false, hoursBefore: 24, cancellationEmail: false }, specialtyTools: SPECIALTY_TOOLS },
  })

  await call('/staff', {
    method: 'POST',
    ...owner,
    body: { fullName: NAMES.reception, email: RECEPTION_EMAIL, phone: '01000000003', role: 'receptionist', status: 'active', password: PASSWORD },
  })
  if (doctorEmail) {
    await call('/staff', {
      method: 'POST',
      ...owner,
      body: { fullName: `د. ${kids.firstName} ${kids.lastName}`, email: doctorEmail, phone: '01000000011', role: 'doctor', status: 'active', password: PASSWORD },
    })
  }

  // Specialties, services and clinicians.
  const specialty = {}
  const services = {}
  for (const item of SPECIALTIES) {
    specialty[item.key] = (await call('/specialties', { method: 'POST', ...owner, body: { name: item.name, department: 'general' } })).id
    services[item.key] = []
    for (const service of item.services) {
      const saved = await call('/services', { method: 'POST', ...owner, body: { specialtyId: specialty[item.key], name: service.name, durationMinutes: service.durationMinutes, price: service.price } })
      services[item.key].push({ ...service, id: saved.id })
    }
  }
  // Charged by the pulse; booked only for the laser package patient below, never at random.
  const pulseLaser = await call('/services', { method: 'POST', ...owner, body: { specialtyId: specialty.derma, name: 'ليزر إزالة شعر (بالنبضة)', durationMinutes: 45, price: 0, pricePerPulse: 1.5 } })
  const doctors = {}
  for (const doctor of DOCTORS) {
    const saved = await call('/doctors', {
      method: 'POST',
      ...owner,
      body: {
        firstName: doctor.firstName,
        lastName: doctor.lastName,
        specialtyIds: [specialty[doctor.key]],
        email: doctor.email,
        phone: doctor.phone,
        yearsExperience: doctor.years,
        bio: doctor.bio,
        serviceIds: [...services[doctor.key].map((service) => service.id), ...(doctor.key === 'derma' ? [pulseLaser.id] : [])],
        workingHours: WORKING_HOURS,
      },
    })
    doctors[doctor.key] = saved.id
  }

  const patients = []
  for (const [index, [firstName, lastName, gender, dateOfBirth]] of PATIENTS.entries()) {
    const saved = await call('/patients', {
      method: 'POST',
      ...owner,
      body: { firstName, lastName, gender, dateOfBirth, phone: `010000001${pad(index)}`, address: pick(['مدينة نصر', 'التجمع الخامس', 'المعادي', 'مصر الجديدة', 'الرحاب']) },
    })
    patients.push({ id: saved.id, kid: KIDS_AGE(dateOfBirth) })
  }
  // Three adults are kept out of the random bookings so their follow-ups stay due.
  const followUpPatients = patients.filter((p) => !p.kid).slice(-3)
  for (const patient of followUpPatients) patient.reserved = true

  // Visits: the last five weeks, today, and the coming week.
  const nextFree = new Map()
  async function book(key, date, { status = 'confirmed', service, patient } = {}) {
    const chosen = service ?? pick(services[key])
    const who = patient ?? (key === 'kids' ? pick(patients.filter((p) => p.kid)) : pick(patients.filter((p) => !p.kid && !p.reserved)))
    const slotKey = `${key}:${iso(date)}`
    const start = nextFree.get(slotKey) ?? 600 + Math.floor(rand() * 4) * 30
    if (start + chosen.durationMinutes > 22 * 60) return null
    nextFree.set(slotKey, start + chosen.durationMinutes + Math.floor(rand() * 3) * 15)
    const appointment = await call('/appointments', {
      method: 'POST',
      ...owner,
      body: { patientId: who.id, doctorId: doctors[key], specialtyId: specialty[key], serviceId: chosen.id, date: iso(date), startTime: hhmm(start), status, source: pick(['reception', 'reception', 'online']) },
    })
    return { appointment, service: chosen, patient: who, date }
  }
  const setStatus = (id, status) => call(`/appointments/${id}/status`, { method: 'PATCH', ...owner, body: { status } })

  const done = []
  // Past visits are booked straight into how they ended, to keep the number of requests down.
  for (let offset = -28; offset <= -1; offset += 1) {
    const date = day(offset)
    if (weekday(date) === 5) continue
    for (const key of Object.keys(doctors)) {
      const visits = Math.floor(rand() * 2.5) // 0-2 per clinician per day
      for (let n = 0; n < visits; n += 1) {
        const roll = rand()
        const status = roll < 0.82 ? 'completed' : roll < 0.92 ? 'cancelled' : 'no-show'
        const booked = await book(key, date, { status })
        if (booked && status === 'completed') done.push(booked)
      }
    }
  }

  // Today: a full board in every state.
  const todayPlan = [
    ['internal', 'completed'], ['internal', 'in-session'], ['internal', 'arrived'], ['internal', 'confirmed'], ['internal', 'pending'],
    ['kids', 'completed'], ['kids', 'arrived'], ['kids', 'confirmed'],
    ['derma', 'completed'], ['derma', 'confirmed'], ['derma', 'pending'],
    ['dental', 'in-session'], ['dental', 'confirmed'],
  ]
  if (weekday(TODAY) !== 5) {
    for (const [key, status] of todayPlan) {
      const booked = await book(key, TODAY)
      if (!booked) continue
      if (status === 'pending') continue
      if (status === 'confirmed') continue
      await setStatus(booked.appointment.id, 'arrived')
      if (status === 'arrived') continue
      await setStatus(booked.appointment.id, 'in-session')
      if (status === 'completed') {
        await setStatus(booked.appointment.id, 'completed')
        done.push(booked)
      }
    }
  }

  for (let offset = 1; offset <= 7; offset += 1) {
    const date = day(offset)
    if (weekday(date) === 5) continue
    for (const key of Object.keys(doctors)) {
      const visits = 1 + Math.floor(rand() * 2)
      for (let n = 0; n < visits; n += 1) await book(key, date, { status: rand() < 0.7 ? 'confirmed' : 'pending' })
    }
  }

  // Follow-ups: older visits whose clinician wanted the patient back two weeks later,
  // so some are late now, and today's finished visits are due back in a month.
  const followUpFrom = (visit, days) => call(`/appointments/${visit.appointment.id}/follow-up`, { method: 'PATCH', ...owner, body: { followUpOn: iso(new Date(visit.date.getTime() + days * 86_400_000)) } })
  for (const [index, [key, offset]] of [['internal', -20], ['derma', -16], ['dental', -9]].entries()) {
    let date = day(offset)
    if (weekday(date) === 5) date = day(offset - 1)
    const visit = await book(key, date, { status: 'completed', patient: followUpPatients[index] })
    if (!visit) continue
    done.push(visit)
    await followUpFrom(visit, 14)
  }
  for (const visit of done.filter((item) => iso(item.date) === iso(TODAY))) await followUpFrom(visit, 30)

  // Invoices and payments for finished visits; a few left owing.
  for (const visit of done) {
    const invoice = await call('/invoices', {
      method: 'POST',
      ...owner,
      body: {
        patientId: visit.patient.id,
        appointmentId: visit.appointment.id,
        issuedOn: iso(visit.date),
        dueOn: iso(visit.date),
        items: [{ description: visit.service.name, quantity: 1, unitPrice: visit.service.price }],
      },
    })
    const roll = rand()
    if (roll < 0.08) continue
    const amount = roll < 0.16 ? Math.round(visit.service.price / 2) : visit.service.price
    await call('/payments', {
      method: 'POST',
      ...owner,
      body: { invoiceId: invoice.id, amount, method: pick(['cash', 'cash', 'cash', 'instapay', 'card', 'wallet']), paidOn: iso(visit.date) },
    })
  }

  // Monthly expenses for this month and the last two.
  for (let back = 0; back < 3; back += 1) {
    const first = new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth() - back, 1))
    for (const expense of EXPENSES) {
      const amount = expense.category === 'rent' || expense.category === 'salaries' ? expense.amount : Math.round(expense.amount * (0.8 + rand() * 0.4))
      await call('/finance/expenses', { method: 'POST', ...owner, body: { ...expense, amount, method: pick(['cash', 'transfer']), paidOn: iso(first) } })
    }
  }

  // Notes from the internal medicine visits (the owner's own patients).
  const ownVisits = done.filter((visit) => visit.appointment.doctorId === doctors.internal).slice(-8)
  for (const visit of ownVisits) {
    const note = pick(NOTES)
    await call('/medical-records', {
      method: 'POST',
      ...owner,
      body: {
        patientId: visit.patient.id,
        appointmentId: visit.appointment.id,
        date: iso(visit.date),
        reason: note.reason,
        diagnosis: note.diagnosis,
        treatment: note.treatment,
        bloodPressure: pick(['120/80', '135/85', '145/95', '125/80']),
        heartRate: 70 + Math.floor(rand() * 20),
        temperature: 37,
      },
    })
  }

  // A dental chart for one adult, and growth measurements for two children.
  const dentalPatient = patients.find((p) => !p.kid && !p.reserved)
  for (const [tooth, status, note] of DENTAL_CHART) {
    await call(`/specialty-tools/dental/${dentalPatient.id}/teeth/${tooth}`, { method: 'PUT', ...owner, body: { status, note } })
  }
  for (const [index, dateOfBirth] of PATIENTS.map((row) => row[3]).entries()) {
    if (!KIDS_AGE(dateOfBirth) || index > 7) continue
    for (const monthsAgo of [12, 6, 0]) {
      const on = new Date(TODAY.getTime() - monthsAgo * 30.4 * 86_400_000)
      const years = (on.getTime() - new Date(`${dateOfBirth}T00:00:00Z`).getTime()) / (365.25 * 86_400_000)
      await call('/specialty-tools/growth', {
        method: 'POST',
        ...owner,
        body: {
          patientId: patients[index].id,
          takenOn: iso(on),
          weightKg: Math.round((2 * years + 8 + rand()) * 10) / 10,
          heightCm: Math.round((6 * years + 77 + rand() * 2) * 10) / 10,
        },
      })
    }
  }

  // Laser by the pulse: a 3,000-pulse package sold to one patient, and two sessions
  // that drew on it; the second ran past the package, so its extra pulses are billed.
  const pulsePackage = await call('/packages', {
    method: 'POST',
    ...owner,
    body: { department: 'general', name: 'باقة ليزر 3000 نبضة', unit: 'pulses', pulseCount: 3000, price: 3600, validityDays: 365, serviceIds: [pulseLaser.id] },
  })
  const laserPatient = patients.find((p) => !p.kid && !p.reserved && p !== dentalPatient)
  await call('/packages/enrollments', { method: 'POST', ...owner, body: { packageId: pulsePackage.id, patientId: laserPatient.id, purchasedOn: iso(day(-30)) } })
  for (const [offset, pulses] of [[-21, 1400], [-7, 1900]]) {
    let date = day(offset)
    if (weekday(date) === 5) date = day(offset - 1)
    const visit = await book('derma', date, { status: 'completed', service: pulseLaser, patient: laserPatient })
    if (!visit) continue
    const recorded = await call(`/appointments/${visit.appointment.id}/pulses`, { method: 'PATCH', ...owner, body: { pulses } })
    if (recorded.pulses > recorded.pulsesFromPackages) {
      await call('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: visit.appointment.id } })
    }
  }

  // A filled-in example for each of the other specialty tools.
  const entry = (patient, tool, kind, takenOn, data, parentId) => call('/specialty-tools/entries', {
    method: 'POST',
    ...owner,
    body: { tool, kind, patientId: patient.id, takenOn: iso(takenOn), data, ...(parentId ? { parentId } : {}) },
  })
  // Blood pressure and sugar coming down over three months.
  for (const [offset, systolic, diastolic, sugarFasting, hba1c, weightKg] of [[-84, 150, 95, 168, 8.4, 92], [-56, 142, 90, 145, null, 90.5], [-28, 134, 86, 128, null, 89], [-3, 126, 82, 112, 6.9, 87.5]]) {
    await entry(patients[4], 'vitals', 'reading', day(offset), { systolic, diastolic, pulse: 78, sugarFasting, hba1c, weightKg, heightCm: 176 })
  }
  // A pregnancy at about 24 weeks with three antenatal visits.
  const pregnancy = await entry(patients[1], 'pregnancy', 'pregnancy', day(-150), {
    lmp: iso(day(-24 * 7)), gravida: 2, para: 1, abortions: 0, cesareans: 1, bloodGroup: 'O+', doneMilestones: ['dating', 'firstLabs', 'nt', 'anomaly'], notes: 'ولادة قيصرية سابقة من 3 سنين.',
  })
  for (const [weeksAgo, weightKg, fetalHeartRate, fundalHeightCm, efwGrams] of [[12, 66, 152, 12, 90], [6, 68.5, 148, 18, 300], [1, 70, 145, 23, 600]]) {
    await entry(patients[1], 'pregnancy', 'visit', day(-weeksAgo * 7), { weightKg, systolic: 110, diastolic: 70, fetalHeartRate, fundalHeightCm, efwGrams, presentation: weeksAgo === 1 ? 'cephalic' : '', ultrasound: 'نمو مناسب لعمر الحمل.' }, pregnancy.id)
  }
  // An operation booked for next week, half the checklist done.
  await entry(patients[6], 'surgery', 'operation', day(6), {
    name: 'استئصال المرارة بالمنظار', hospital: 'مستشفى السلام الدولي', time: '09:00', cost: 35000, deposit: 10000,
    checklist: { labs: true, fasting: false, consent: true, anesthesia: false, admission: false }, notes: 'صيام 8 ساعات قبل العملية.',
  })
  // A wrist fracture in a cast that comes off in three days.
  await entry(patients[12], 'body', 'mark', day(-25), { view: 'front', x: 22, y: 48, label: 'كسر الرسغ الأيمن', note: 'كسر بسيط بدون إزاحة.' })
  await entry(patients[12], 'body', 'cast', day(-25), { area: 'الرسغ الأيمن', type: 'cast', removeOn: iso(day(3)), notes: 'أشعة متابعة قبل الفك.' })
  // An eye exam with a glasses prescription.
  await entry(patients[17], 'eye', 'exam', day(-10), {
    vaRight: '6/9', vaLeft: '6/12', iopRight: 16, iopLeft: 17, pd: 63,
    right: { sph: -1.25, cyl: -0.5, axis: 180, add: 2 }, left: { sph: -1.75, cyl: -0.75, axis: 170, add: 2 }, notes: 'نظارة للقراءة والبعيد (ملتيفوكال).',
  })
  // The laser package patient's sessions, with the device settings.
  for (const [offset, fluence, pulses] of [[-21, 14, 1400], [-7, 16, 1900]]) {
    await entry(laserPatient, 'laser', 'session', day(offset), { device: 'Candela GentleMax Pro', area: 'الرجلين كاملة', fluence, spotMm: 18, pulseMs: 3, pulses, skinType: 'III', reaction: 'احمرار خفيف اختفى في نفس اليوم' })
  }
  // Knee physiotherapy: the pain eases and the knee bends further.
  for (const [offset, painScore, rangeDeg] of [[-20, 7, 85], [-13, 5, 100], [-6, 3, 115]]) {
    await entry(patients[8], 'physio', 'session', day(offset), { painScore, joint: 'الركبة اليمنى', movement: 'ثني', rangeDeg, exercises: 'تمارين تقوية العضلة الأمامية 3 مرات يومياً، وكمادات تلج بعد التمرين.' })
  }
  for (const [offset, calories, fatPercent] of [[-28, 1800, 38], [-7, 1600, 35]]) {
    await entry(patients[3], 'nutrition', 'visit', day(offset), { goal: 'lose', calories, proteinG: 90, fatPercent, meals: 'فطار: زبادي وخيار. غدا: فراخ مشوية وسلطة. عشا: عيش بلدي وبيض.' })
  }
  for (const [offset, rate, qtc, rhythm, finding] of [[-60, 110, 448, 'af', 'رجفان أذيني مع سرعة مرتفعة.'], [-10, 74, 420, 'sinus', 'نظم جيبي، مفيش تغيرات إقفارية.']]) {
    await entry(patients[4], 'heart', 'ecg', day(offset), { rhythm, rate, qtcMs: qtc, st: 'normal', finding })
  }
  for (const [offset, ef, wall] of [[-60, 48, 'hypokinesia'], [-10, 55, 'normal']]) {
    await entry(patients[4], 'heart', 'echo', day(offset), { ef, lvidd: ef < 50 ? 58 : 50, la: 42, pasp: ef < 50 ? 40 : 28, wall, valves: 'ارتجاع ميترالي بسيط.', effusion: 'none' })
  }
  await entry(patients[9], 'neuro', 'exam', day(-20), { consciousness: 'alert', gcs: 15, pupils: 'equal', powerRight: 5, powerLeft: 4, sensation: 'normal', gait: 'normal', cranial: 'ضعف بسيط في العصب السابع الأيسر.' })
  await entry(patients[9], 'neuro', 'seizure', day(-40), { type: 'focal', durationMin: 2, notes: 'تشنج في الذراع اليمين، ورجع الوعي بعدها.' })
  await entry(patients[9], 'neuro', 'headache', day(-20), { score: 7, site: 'نصف الرأس الشمال', quality: 'throbbing', aura: true, notes: 'صداع نصفي مع غثيان.' })
  await entry(patients[9], 'neuro', 'headache', day(-3), { score: 3, site: 'نصف الرأس الشمال', quality: 'throbbing', aura: false })
  await entry(patients[9], 'neuro', 'stroke', day(-8), { nihss: 6, side: 'left', thrombolysis: false, notes: 'ضعف في الطرف الأيمن بدأ من ساعات.' })
  await entry(patients[9], 'neuro', 'eeg', day(-30), { result: 'epileptiform', finding: 'موجات حادة في الفص الصدغي الأيسر.' })

  return { clinicId: owner.clinicId, requests: calls, patients: patients.length, finishedVisits: done.length, ownerEmail: EMAIL, receptionEmail: RECEPTION_EMAIL, doctorEmail }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const api = process.argv[2] ?? 'https://api.eyadix.app/api/v1'
  console.log(`Creating the demo clinic on ${api}`)
  createDemo({
    api,
    email: process.env.DEMO_EMAIL,
    receptionEmail: process.env.DEMO_RECEPTION_EMAIL,
    password: process.env.DEMO_PASSWORD,
    slug: process.env.DEMO_SLUG,
  })
    .then((summary) => console.log(JSON.stringify(summary, null, 2)))
    .catch((error) => {
      console.error(error.message)
      process.exit(1)
    })
}
