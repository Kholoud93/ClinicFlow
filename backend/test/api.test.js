import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import test from 'node:test'
import mongoose from 'mongoose'
import { createApp } from '../src/app.js'
import { connectDatabase } from '../src/config/database.js'
import { env } from '../src/config/env.js'
import { Appointment } from '../src/modules/appointments/appointment.model.js'
import { Clinic } from '../src/modules/clinics/clinic.model.js'
import { Doctor } from '../src/modules/doctors/doctor.model.js'
import { Invoice } from '../src/modules/invoices/invoice.model.js'
import { Membership } from '../src/modules/memberships/membership.model.js'
import { Patient } from '../src/modules/patients/patient.model.js'
import { Prescription } from '../src/modules/prescriptions/prescription.model.js'
import { AuditLog } from '../src/modules/audit-logs/audit-log.model.js'
import { MeasureRequest, MeasureResponse } from '../src/modules/measures/measure.model.js'
import { MedicalRecord } from '../src/modules/medical-records/medical-record.model.js'
import { Service } from '../src/modules/services/service.model.js'
import { Specialty } from '../src/modules/specialties/specialty.model.js'
import { cancellationMessage, sendDueReminders } from '../src/modules/reminders/reminder.service.js'
import { User } from '../src/modules/users/user.model.js'
import { totpCode } from '../src/utils/totp.js'

const app = createApp()
let server
let baseUrl

async function request(path, { method = 'GET', token, clinicId, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (clinicId) headers['X-Clinic-Id'] = clinicId
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await response.json()
  return { status: response.status, json }
}

test.before(async () => {
  await connectDatabase(env.mongodbUri)
  await Promise.all([
    User.deleteMany({}),
    Clinic.deleteMany({}),
    Membership.deleteMany({}),
    Specialty.deleteMany({}),
    Service.deleteMany({}),
    Doctor.deleteMany({}),
    Patient.deleteMany({}),
    Appointment.deleteMany({}),
    MedicalRecord.deleteMany({}),
    Prescription.deleteMany({}),
    AuditLog.deleteMany({}),
    Invoice.deleteMany({}),
    MeasureResponse.deleteMany({}),
    MeasureRequest.deleteMany({}),
  ])
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  const { port } = server.address()
  baseUrl = `http://127.0.0.1:${port}/api/v1`
})

test.after(async () => {
  await new Promise((resolve) => server.close(resolve))
  await mongoose.disconnect()
})

test('health endpoint reports database status', async () => {
  const { status, json } = await request('/health')
  assert.equal(status, 200)
  assert.equal(json.success, true)
  assert.equal(json.data.database, 'connected')
})

test('auth, clinic context, and tenant isolation', async () => {
  const registerA = await request('/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Owner A',
      email: 'owner-a@example.com',
      phone: '+966500000001',
      password: 'password123',
    },
  })
  assert.equal(registerA.status, 201)
  const tokenA = registerA.json.data.token

  const clinicA = await request('/clinics', {
    method: 'POST',
    token: tokenA,
    body: {
      name: 'Clinic A',
      slug: 'clinic-a',
      phone: '+966511111111',
      email: 'a@clinic.test',
      address: 'Street 1',
      city: 'Riyadh',
      country: 'Egypt',
    },
  })
  assert.equal(clinicA.status, 201)
  const clinicAId = clinicA.json.data.clinic.id

  const registerB = await request('/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Owner B',
      email: 'owner-b@example.com',
      phone: '+966500000002',
      password: 'password123',
    },
  })
  const tokenB = registerB.json.data.token
  const clinicB = await request('/clinics', {
    method: 'POST',
    token: tokenB,
    body: {
      name: 'Clinic B',
      slug: 'clinic-b',
      phone: '+966522222222',
      email: 'b@clinic.test',
      address: 'Street 2',
      city: 'Jeddah',
      country: 'Egypt',
    },
  })
  const clinicBId = clinicB.json.data.clinic.id

  const patientA = await request('/patients', {
    method: 'POST',
    token: tokenA,
    clinicId: clinicAId,
    body: {
      firstName: 'Amina',
      lastName: 'Hassan',
      phone: '+966551111111',
      email: 'amina@example.com',
      dateOfBirth: '1992-04-12',
      gender: 'female',
    },
  })
  assert.equal(patientA.status, 201)

  // One phone can hold a family; only the same name on it is a duplicate.
  const samePerson = { firstName: 'amina', lastName: 'hassan', phone: '+966 55 111 1111', dateOfBirth: '1992-04-12', gender: 'female' }
  assert.equal((await request('/patients', { method: 'POST', token: tokenA, clinicId: clinicAId, body: samePerson })).status, 409)
  const sibling = await request('/patients', {
    method: 'POST',
    token: tokenA,
    clinicId: clinicAId,
    body: { firstName: 'هبة', lastName: 'حسن', phone: '+966551111111', dateOfBirth: '2001-02-03', gender: 'female' },
  })
  assert.equal(sibling.status, 201)
  const renamed = await request(`/patients/${sibling.json.data.id}`, { method: 'PATCH', token: tokenA, clinicId: clinicAId, body: { firstName: 'Amina', lastName: 'Hassan' } })
  assert.equal(renamed.status, 409)
  const samePhoneEdit = await request(`/patients/${sibling.json.data.id}`, { method: 'PATCH', token: tokenA, clinicId: clinicAId, body: { phone: '+966551111111' } })
  assert.equal(samePhoneEdit.status, 200)
  // Searching "هبه" finds "هبة".
  const found = await request(`/patients?search=${encodeURIComponent('هبه')}`, { token: tokenA, clinicId: clinicAId })
  assert.deepEqual(found.json.data.map((item) => item.id), [sibling.json.data.id])

  const leak = await request('/patients', {
    token: tokenB,
    clinicId: clinicAId,
  })
  assert.equal(leak.status, 403)

  const ownList = await request('/patients', {
    token: tokenB,
    clinicId: clinicBId,
  })
  assert.equal(ownList.status, 200)
  assert.equal(ownList.json.data.length, 0)
})

test('appointment validation prevents double booking', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Booking Owner',
      email: 'booking-owner@example.com',
      phone: '+966500000003',
      password: 'password123',
    },
  })
  const token = register.json.data.token
  const clinic = await request('/clinics', {
    method: 'POST',
    token,
    body: {
      name: 'Booking Clinic',
      slug: 'booking-clinic',
      type: 'mental-health',
      phone: '+966533333333',
      email: 'booking@clinic.test',
      address: 'Street 3',
      city: 'Riyadh',
      country: 'Egypt',
    },
  })
  const clinicId = clinic.json.data.clinic.id

  const specialty = await request('/specialties', {
    method: 'POST',
    token,
    clinicId,
    body: { name: 'Individual Therapy', department: 'therapy', description: 'Psychotherapy' },
  })
  const specialtyId = specialty.json.data.id

  const service = await request('/services', {
    method: 'POST',
    token,
    clinicId,
    body: {
      specialtyId,
      name: 'Consultation',
      durationMinutes: 30,
      price: 150,
    },
  })
  const serviceId = service.json.data.id

  const doctor = await request('/doctors', {
    method: 'POST',
    token,
    clinicId,
    body: {
      firstName: 'Samir',
      lastName: 'Fadel',
      specialtyId,
      email: 'samir@booking.clinic',
      phone: '+966554444444',
      serviceIds: [serviceId],
    },
  })
  const doctorId = doctor.json.data.id
  assert.equal(doctor.json.data.department, 'therapy')

  const psychiatry = await request('/specialties', {
    method: 'POST',
    token,
    clinicId,
    body: { name: 'Adult Psychiatry', department: 'psychiatry' },
  })
  const crossDepartment = await request('/doctors', {
    method: 'POST',
    token,
    clinicId,
    body: {
      firstName: 'Hany',
      lastName: 'Lotfy',
      specialtyId: psychiatry.json.data.id,
      email: 'hany@booking.clinic',
      phone: '+966554444445',
      serviceIds: [serviceId],
    },
  })
  assert.equal(crossDepartment.status, 400)

  const patient = await request('/patients', {
    method: 'POST',
    token,
    clinicId,
    body: {
      firstName: 'Omar',
      lastName: 'Nasser',
      phone: '+966555555555',
      dateOfBirth: '1984-11-03',
      gender: 'male',
    },
  })
  const patientId = patient.json.data.id

  const first = await request('/appointments', {
    method: 'POST',
    token,
    clinicId,
    body: {
      patientId,
      doctorId,
      specialtyId,
      serviceId,
      date: '2026-11-23',
      startTime: '10:00',
      source: 'reception',
      status: 'confirmed',
    },
  })
  assert.equal(first.status, 201)
  assert.equal(first.json.data.department, 'therapy')

  const conflict = await request('/appointments', {
    method: 'POST',
    token,
    clinicId,
    body: {
      patientId,
      doctorId,
      specialtyId,
      serviceId,
      date: '2026-11-23',
      startTime: '10:00',
      source: 'reception',
    },
  })
  assert.equal(conflict.status, 409)
})

test('platform admin can create a clinic with owner and specialties', async () => {
  const { hashPassword } = await import('../src/utils/password.js')
  await User.create({
    fullName: 'Platform Admin',
    email: 'platform-admin@example.com',
    phone: '+966500000099',
    passwordHash: await hashPassword('password123'),
    accountStatus: 'active',
    isPlatformAdmin: true,
  })

  const login = await request('/auth/login', {
    method: 'POST',
    body: { email: 'platform-admin@example.com', password: 'password123' },
  })
  assert.equal(login.status, 200)
  const token = login.json.data.token

  const clinicBody = {
    name: 'Smile Clinic HQ',
    slug: 'smile-clinic-hq',
    type: 'mental-health',
    description: 'Dental care',
    phone: '+966114440001',
    email: 'hq@smile.test',
    website: '',
    country: 'Egypt',
    city: 'Riyadh',
    area: 'Olaya',
    address: 'King Fahd Road',
    buildingNumber: '12',
    mapsUrl: '',
    specialties: [
      { name: 'Adult Psychiatry', department: 'psychiatry' },
      { name: 'Individual Therapy', department: 'therapy' },
    ],
    owner: {
      fullName: 'Sara Owner',
      email: 'sara.owner@smile.test',
      phone: '+966551112233',
      password: 'password123',
    },
    plan: 'monthly',
    annualFee: 600,
    subscriptionStatus: 'active',
    subscriptionStartsAt: '2026-11-01',
    status: 'active',
    workingHours: Array.from({ length: 7 }, (_, day) => ({
      day,
      enabled: day < 5,
      start: '09:00',
      end: '17:00',
    })),
  }

  const created = await request('/platform/clinics', {
    method: 'POST',
    token,
    body: clinicBody,
  })
  assert.equal(created.status, 201)
  assert.equal(created.json.data.clinic.slug, 'smile-clinic-hq')
  assert.equal(created.json.data.owner.email, 'sara.owner@smile.test')
  assert.equal(created.json.data.owner.membership.role, 'owner')
  assert.equal(created.json.data.specialties.length, 2)
  assert.equal(created.json.data.owner.passwordHash, undefined)
  assert.equal(created.json.data.clinic.plan, 'monthly')
  assert.equal(created.json.data.clinic.annualFee, 600)

  // The old three-tier plan names are no longer offered.
  const oldPlan = await request('/platform/clinics', { method: 'POST', token, body: { ...clinicBody, slug: 'old-plan', plan: 'growth' } })
  assert.equal(oldPlan.status, 400)

  const duplicateSlug = await request('/platform/clinics', {
    method: 'POST',
    token,
    body: {
      ...clinicBody,
      email: 'hq2@smile.test',
      owner: {
        fullName: 'Other Owner',
        email: 'other.owner@smile.test',
        phone: '+966551112244',
        password: 'password123',
      },
    },
  })
  assert.equal(duplicateSlug.status, 409)

  const duplicateOwner = await request('/platform/clinics', {
    method: 'POST',
    token,
    body: {
      name: 'Second Clinic',
      slug: 'second-clinic',
      type: 'mental-health',
      phone: '+966114440002',
      email: 'second@smile.test',
      country: 'Egypt',
      city: 'Jeddah',
      address: 'Palestine Street',
      specialties: [{ name: 'Child Psychiatry', department: 'psychiatry' }],
      owner: {
        fullName: 'Sara Owner',
        email: 'sara.owner@smile.test',
        phone: '+966551112233',
        password: 'password123',
      },
    },
  })
  assert.equal(duplicateOwner.status, 409)

  const reusedOwner = await request('/platform/clinics', {
    method: 'POST',
    token,
    body: {
      name: 'Second Clinic',
      slug: 'second-clinic',
      type: 'mental-health',
      phone: '+966114440002',
      email: 'second@smile.test',
      country: 'Egypt',
      city: 'Jeddah',
      address: 'Palestine Street',
      specialties: [{ name: 'Child Psychiatry', department: 'psychiatry' }],
      owner: {
        email: 'sara.owner@smile.test',
        reuseExisting: true,
      },
    },
  })
  assert.equal(reusedOwner.status, 201)
  assert.equal(reusedOwner.json.data.owner.id, created.json.data.owner.id)
  assert.notEqual(reusedOwner.json.data.clinic.id, created.json.data.clinic.id)
  // With no plan given, a clinic is on the yearly plan at its list price.
  assert.equal(reusedOwner.json.data.clinic.plan, 'yearly')
  assert.equal(reusedOwner.json.data.clinic.annualFee, 6000)

  const unauthorized = await request('/platform/clinics', {
    method: 'POST',
    body: {
      name: 'Blocked',
      slug: 'blocked-clinic',
      phone: '+966114440003',
      type: 'mental-health',
      email: 'blocked@smile.test',
      country: 'Egypt',
      city: 'Riyadh',
      address: 'Street',
      specialties: [{ name: 'Adult Psychiatry', department: 'psychiatry' }],
      owner: {
        fullName: 'Nope',
        email: 'nope@smile.test',
        phone: '+966551112255',
        password: 'password123',
      },
    },
  })
  assert.equal(unauthorized.status, 401)
})

test('public booking creates pending online appointment', async () => {
  const clinic = await Clinic.findOne({ slug: 'booking-clinic' })
  const specialty = await Specialty.findOne({ clinicId: clinic._id })
  const service = await Service.findOne({ clinicId: clinic._id })
  const doctor = await Doctor.findOne({ clinicId: clinic._id })

  const booking = await request(`/public/clinics/${clinic.slug}/bookings`, {
    method: 'POST',
    body: {
      specialtyId: specialty._id.toString(),
      doctorId: doctor._id.toString(),
      serviceId: service._id.toString(),
      date: '2030-11-26',
      startTime: '11:00',
      firstName: 'Lama',
      lastName: 'Saeed',
      phone: '+966556666666',
      email: 'lama@example.com',
      dateOfBirth: '1991-03-09',
      gender: 'female',
      reason: 'Checkup',
    },
  })
  assert.equal(booking.status, 201)
  assert.equal(booking.json.data.appointment.source, 'online')
  assert.equal(booking.json.data.appointment.status, 'pending')
  assert.equal(booking.json.data.appointment.mode, 'in-person')
  assert.ok(booking.json.data.reference)
  // A visitor never gets the patient file's id or its visit page link.
  assert.equal(booking.json.data.appointment.visitToken, undefined)
  assert.equal(booking.json.data.appointment.patientId, undefined)
  // A file this booking opened gets its visit page link, for the follow-up page.
  assert.ok(booking.json.data.visitToken)
  assert.equal((await request(`/public/visits/${booking.json.data.visitToken}`)).status, 200)

  // Booking an online service makes an online appointment.
  const online = await Service.create({
    clinicId: clinic._id,
    specialtyId: specialty._id,
    department: specialty.department,
    name: 'Online session',
    durationMinutes: service.durationMinutes,
    price: service.price * 2,
    mode: 'online',
  })
  doctor.serviceIds.push(online._id)
  await doctor.save()
  const services = await request(`/public/clinics/${clinic.slug}/services`)
  assert.equal(services.json.data.find((item) => item.id === online._id.toString()).mode, 'online')
  const onlineBooking = await request(`/public/clinics/${clinic.slug}/bookings`, {
    method: 'POST',
    body: {
      specialtyId: specialty._id.toString(),
      doctorId: doctor._id.toString(),
      serviceId: online._id.toString(),
      date: '2030-11-26',
      startTime: '13:00',
      firstName: 'Lama',
      lastName: 'Saeed',
      phone: '+966556666666',
      dateOfBirth: '1991-03-09',
      gender: 'female',
    },
  })
  assert.equal(onlineBooking.status, 201)
  assert.equal(onlineBooking.json.data.appointment.mode, 'online')
  // The same phone again is a file already on record: its link leaves the file's details out.
  assert.ok(onlineBooking.json.data.visitToken)
  const lockedVisit = (await request(`/public/visits/${onlineBooking.json.data.visitToken}`)).json.data
  assert.equal(lockedVisit.detailsLocked, true)
  assert.equal(lockedVisit.patient.dateOfBirth, '')
  assert.equal(lockedVisit.patient.email, '')
  assert.equal((await request(`/public/visits/${onlineBooking.json.data.visitToken}/details`, { method: 'PATCH', body: { email: 'other@example.com' } })).status, 403)

  // A refused booking (the slot is taken) leaves no new patient file behind.
  const taken = await request(`/public/clinics/${clinic.slug}/bookings`, {
    method: 'POST',
    body: {
      specialtyId: specialty._id.toString(),
      doctorId: doctor._id.toString(),
      serviceId: service._id.toString(),
      date: '2030-11-26',
      startTime: '11:00',
      firstName: 'Nour',
      lastName: 'Adel',
      phone: '+966557777777',
      dateOfBirth: '1995-05-05',
      gender: 'female',
    },
  })
  assert.equal(taken.status, 409)
  assert.equal(await Patient.countDocuments({ clinicId: clinic._id, phoneDigits: '966557777777' }), 0)
})

test('psychiatric notes and prescriptions are limited to psychiatrists', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Rx Owner',
      email: 'rx-owner@example.com',
      phone: '+201000000010',
      password: 'password123',
    },
  })
  const ownerToken = register.json.data.token
  const clinic = await request('/clinics', {
    method: 'POST',
    token: ownerToken,
    body: {
      name: 'Rx Clinic',
      slug: 'rx-clinic',
      type: 'mental-health',
      phone: '+201000000011',
      email: 'rx@clinic.test',
      address: 'Street 9',
      city: 'Cairo',
      country: 'Egypt',
    },
  })
  const clinicId = clinic.json.data.clinic.id
  const owner = { token: ownerToken, clinicId }

  async function addSpecialty(name, department) {
    const res = await request('/specialties', { method: 'POST', ...owner, body: { name, department } })
    return res.json.data.id
  }
  const psychiatryId = await addSpecialty('Adult Psychiatry', 'psychiatry')
  const therapyId = await addSpecialty('Individual Therapy', 'therapy')

  async function addClinician(fullName, email, role, specialtyId) {
    await request('/staff', {
      method: 'POST',
      ...owner,
      body: { fullName, email, phone: '+201000000099', role, status: 'active', password: 'password123' },
    })
    const [firstName, lastName] = fullName.split(' ')
    await request('/doctors', {
      method: 'POST',
      ...owner,
      body: { firstName, lastName, specialtyId, email, phone: '+201000000099', serviceIds: [] },
    })
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId }
  }
  const psychiatrist = await addClinician('Ahmed Samir', 'ahmed@rx.test', 'psychiatrist', psychiatryId)
  const therapist = await addClinician('Mariam Adel', 'mariam@rx.test', 'therapist', therapyId)

  const me = await request('/doctors/me', psychiatrist)
  assert.equal(me.status, 200)
  assert.equal(me.json.data.department, 'psychiatry')
  const therapistMe = await request('/doctors/me', therapist)

  // A clinician can practise several specialties within one department.
  const addictionId = await addSpecialty('Addiction Psychiatry', 'psychiatry')
  const mixed = await request(`/doctors/${me.json.data.id}`, {
    method: 'PATCH', ...owner, body: { specialtyIds: [psychiatryId, therapyId] },
  })
  assert.equal(mixed.status, 400)
  const multi = await request(`/doctors/${me.json.data.id}`, {
    method: 'PATCH', ...owner, body: { specialtyIds: [psychiatryId, addictionId] },
  })
  assert.equal(multi.status, 200)
  assert.deepEqual(multi.json.data.specialtyIds, [psychiatryId, addictionId])
  assert.equal(multi.json.data.specialtyId, psychiatryId)
  assert.equal(multi.json.data.department, 'psychiatry')
  const byAddiction = await request(`/doctors?specialtyId=${addictionId}`, owner)
  assert.deepEqual(byAddiction.json.data.map((item) => item.id), [me.json.data.id])
  const publicByAddiction = await request(`/public/clinics/rx-clinic/doctors?specialtyId=${addictionId}`)
  assert.deepEqual(publicByAddiction.json.data.map((item) => item.id), [me.json.data.id])

  const patient = await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Omar', lastName: 'Faris', phone: '+201222222222', dateOfBirth: '1988-09-03', gender: 'male' },
  })
  const patientId = patient.json.data.id
  // Clinicians write only for patients on their care team: here, through the primary clinician.
  const assignTo = async (doctorId) =>
    assert.equal((await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { primaryDoctorId: doctorId } })).status, 200)
  await assignTo(therapistMe.json.data.id)

  const wrongDepartmentNote = await request('/medical-records', {
    method: 'POST',
    ...therapist,
    body: {
      patientId,
      doctorId: therapistMe.json.data.id,
      type: 'psychiatric-assessment',
      date: '2026-12-01',
      diagnosis: 'Generalized anxiety disorder',
    },
  })
  assert.equal(wrongDepartmentNote.status, 400)
  await assignTo(me.json.data.id)

  const note = await request('/medical-records', {
    method: 'POST',
    ...psychiatrist,
    body: {
      patientId,
      doctorId: me.json.data.id,
      type: 'psychiatric-assessment',
      date: '2026-12-01',
      reason: 'Low mood for two months',
      complaintInformant: 'Wife says he stopped going to work',
      organicHistory: { hypertension: 'Since 2019, on amlodipine', hypothyroidism: 'Treated' },
      differentialDiagnosis: 'Adjustment disorder; hypothyroidism-related mood change',
      mentalStatus: { mood: 'Low', affect: 'Constricted' },
      risk: { suicide: 'low', notes: 'Passive thoughts, no plan' },
      diagnosis: 'Major depressive disorder',
      diagnosisCode: 'F32.1',
    },
  })
  assert.equal(note.status, 201)
  assert.equal(note.json.data.mentalStatus.mood, 'Low')
  assert.equal(note.json.data.risk.suicide, 'low')
  assert.equal(note.json.data.complaintInformant, 'Wife says he stopped going to work')
  assert.equal(note.json.data.organicHistory.hypertension, 'Since 2019, on amlodipine')
  assert.equal(note.json.data.organicHistory.diabetes, '')
  assert.match(note.json.data.differentialDiagnosis, /Adjustment disorder/)
  // Updating one illness keeps the others.
  const updatedNote = await request(`/medical-records/${note.json.data.id}`, {
    method: 'PATCH',
    ...psychiatrist,
    body: { organicHistory: { diabetes: 'Type 2' } },
  })
  assert.equal(updatedNote.status, 200)
  assert.equal(updatedNote.json.data.organicHistory.diabetes, 'Type 2')
  assert.equal(updatedNote.json.data.organicHistory.hypertension, 'Since 2019, on amlodipine')

  // A quick follow-up needs only a date and notes; the diagnosis on file carries over.
  const followUp = await request('/medical-records', {
    method: 'POST',
    ...psychiatrist,
    body: { patientId, type: 'psychiatric-follow-up', date: '2026-12-15', notes: 'Sleeping better, mood 6/10' },
  })
  assert.equal(followUp.status, 201)
  assert.equal(followUp.json.data.diagnosis, 'Major depressive disorder')
  assert.equal(followUp.json.data.diagnosisCode, 'F32.1')
  const noDiagnosis = await request('/medical-records', {
    method: 'POST',
    ...psychiatrist,
    body: { patientId, type: 'psychiatric-assessment', date: '2026-12-16', reason: 'Review' },
  })
  assert.equal(noDiagnosis.status, 400)

  const rxBody = {
    patientId,
    recordId: note.json.data.id,
    date: '2026-12-01',
    items: [{ drugName: 'Sertraline', strength: '50 mg', dose: '1 tablet', frequency: 'Once daily', duration: '4 weeks' }],
  }
  assert.equal((await request('/prescriptions', { method: 'POST', ...therapist, body: rxBody })).status, 403)
  assert.equal((await request('/prescriptions', { method: 'POST', ...owner, body: rxBody })).status, 403)

  const rx = await request('/prescriptions', { method: 'POST', ...psychiatrist, body: rxBody })
  assert.equal(rx.status, 201)
  assert.equal(rx.json.data.doctorId, me.json.data.id)
  assert.match(rx.json.data.reference, /^RX-/)

  const empty = await request('/prescriptions', { method: 'POST', ...psychiatrist, body: { ...rxBody, items: [] } })
  assert.equal(empty.status, 400)

  const cancelled = await request(`/prescriptions/${rx.json.data.id}/cancel`, { method: 'POST', ...psychiatrist, body: { reason: 'Dose change' } })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.json.data.status, 'cancelled')

  const ownerList = await request('/prescriptions', owner)
  assert.equal(ownerList.status, 200)
  assert.equal(ownerList.json.data.length, 1)
})

test('clinical notes: authorship, care team access, signing, private notes and audit', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Privacy Owner', email: 'privacy-owner@example.com', phone: '+201000000020', password: 'password123' },
  })
  const ownerToken = register.json.data.token
  const clinic = await request('/clinics', {
    method: 'POST',
    token: ownerToken,
    body: {
      name: 'Privacy Clinic',
      slug: 'privacy-clinic',
      type: 'mental-health',
      phone: '+201000000021',
      email: 'privacy@clinic.test',
      address: 'Street 10',
      city: 'Cairo',
      country: 'Egypt',
    },
  })
  const clinicId = clinic.json.data.clinic.id
  const owner = { token: ownerToken, clinicId }
  const therapyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'CBT', department: 'therapy' } })).json.data.id

  async function addTherapist(fullName, email) {
    await request('/staff', {
      method: 'POST',
      ...owner,
      body: { fullName, email, phone: '+201000000098', role: 'therapist', status: 'active', password: 'password123' },
    })
    const [firstName, lastName] = fullName.split(' ')
    await request('/doctors', {
      method: 'POST',
      ...owner,
      body: { firstName, lastName, specialtyId: therapyId, email, phone: '+201000000098', serviceIds: [] },
    })
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    const session = { token: login.json.data.token, clinicId }
    const me = await request('/doctors/me', session)
    return { ...session, doctorId: me.json.data.id }
  }
  const mariam = await addTherapist('Mariam Adel', 'mariam@privacy.test')
  const omar = await addTherapist('Omar Hany', 'omar@privacy.test')
  await request('/staff', {
    method: 'POST',
    ...owner,
    body: { fullName: 'Front Desk', email: 'desk@privacy.test', phone: '+201000000097', role: 'receptionist', status: 'active', password: 'password123' },
  })
  // A new account needs its own temporary password; there is no shared default.
  const noPassword = await request('/staff', {
    method: 'POST',
    ...owner,
    body: { fullName: 'No Password', email: 'nopass@privacy.test', phone: '+201000000096', role: 'receptionist', status: 'active' },
  })
  assert.equal(noPassword.status, 400)
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: 'nopass@privacy.test', password: 'ChangeMe123!' } })).status, 401)
  const desk = {
    token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@privacy.test', password: 'password123' } })).json.data.token,
    clinicId,
  }

  const patientId = (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Salma', lastName: 'Nabil', phone: '+201333333333', dateOfBirth: '1995-04-11', gender: 'female' },
  })).json.data.id

  const noteBody = {
    patientId,
    type: 'therapy-session',
    date: '2026-12-01',
    reason: 'Work stress',
    diagnosis: 'Adjustment disorder',
    notes: 'Explored triggers at work.',
    privateNotes: 'Countertransference: reminds me of a past client.',
  }

  // Owners without a clinician profile do not write notes; nobody writes as someone else.
  assert.equal((await request('/medical-records', { method: 'POST', ...owner, body: noteBody })).status, 403)
  assert.equal((await request('/medical-records', { method: 'POST', ...omar, body: { ...noteBody, doctorId: mariam.doctorId } })).status, 403)

  // Clinicians write only for patients on their care team: Mariam is Salma's primary clinician.
  assert.equal((await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { primaryDoctorId: mariam.doctorId } })).status, 200)
  const created = await request('/medical-records', { method: 'POST', ...mariam, body: noteBody })
  assert.equal(created.status, 201)
  const note = created.json.data
  assert.equal(note.doctorId, mariam.doctorId)
  assert.equal(note.status, 'draft')
  assert.equal(note.privateNotes, noteBody.privateNotes)
  assert.equal(note.permissions.canEdit, true)

  // Another therapist outside the care team cannot see the note at all.
  assert.equal((await request(`/medical-records/${note.id}`, omar)).status, 404)
  assert.equal((await request(`/medical-records?patientId=${patientId}`, omar)).json.data.length, 0)
  assert.equal((await request('/medical-records', omar)).json.data.length, 0)
  // Reception has no access to clinical notes.
  assert.equal((await request(`/medical-records/${note.id}`, desk)).status, 403)

  // The owner can read and edit it for oversight, private notes included.
  const ownerView = await request(`/medical-records/${note.id}`, owner)
  assert.equal(ownerView.status, 200)
  assert.equal(ownerView.json.data.privateNotes, noteBody.privateNotes)
  assert.equal(ownerView.json.data.hasPrivateNotes, true)
  assert.equal(ownerView.json.data.permissions.canEdit, true)
  const ownerEdit = await request(`/medical-records/${note.id}`, { method: 'PATCH', ...owner, body: { notes: 'Changed', privateNotes: noteBody.privateNotes } })
  assert.equal(ownerEdit.status, 200)
  assert.equal(ownerEdit.json.data.privateNotes, noteBody.privateNotes)
  // A session with private notes stays a therapy session, so they're never dropped.
  assert.equal((await request(`/medical-records/${note.id}`, { method: 'PATCH', ...owner, body: { type: 'general' } })).status, 409)
  // Reading the clinic's notes without naming a patient is logged too.
  assert.equal((await request('/medical-records', owner)).status, 200)
  assert.ok(await AuditLog.exists({ action: 'record.list-all' }))
  // The owner's edit leaves the private notes and the authorship alone.
  const afterOwner = await request(`/medical-records/${note.id}`, mariam)
  assert.equal(afterOwner.json.data.privateNotes, noteBody.privateNotes)
  assert.equal(afterOwner.json.data.permissions.canSign, true)

  // Once Omar has an appointment with the patient he joins the care team (still no private notes).
  await Appointment.create({
    clinicId,
    patientId,
    doctorId: omar.doctorId,
    specialtyId: therapyId,
    serviceId: new mongoose.Types.ObjectId(),
    department: 'therapy',
    date: '2026-12-05',
    startTime: '10:00',
    endTime: '10:50',
    startAt: new Date('2026-12-05T08:00:00.000Z'),
    endAt: new Date('2026-12-05T08:50:00.000Z'),
    status: 'confirmed',
    source: 'reception',
    bookingReference: 'PRIV-0001',
  })
  const omarScoped = await request(`/medical-records/${note.id}`, omar)
  assert.equal(omarScoped.status, 200)
  assert.equal(omarScoped.json.data.privateNotes, undefined)
  assert.equal(omarScoped.json.data.permissions.canEdit, false)
  assert.equal((await request(`/medical-records/${note.id}`, { method: 'PATCH', ...omar, body: { notes: 'x' } })).status, 403)

  // The author edits the draft, then signs it; after that it is locked.
  const edited = await request(`/medical-records/${note.id}`, { method: 'PATCH', ...mariam, body: { notes: 'Explored triggers; set a sleep goal.' } })
  assert.equal(edited.status, 200)
  assert.equal((await request(`/medical-records/${note.id}/sign`, { method: 'POST', ...omar })).status, 403)
  const signed = await request(`/medical-records/${note.id}/sign`, { method: 'POST', ...mariam })
  assert.equal(signed.status, 200)
  assert.equal(signed.json.data.status, 'signed')
  assert.ok(signed.json.data.signedAt)
  assert.equal((await request(`/medical-records/${note.id}`, { method: 'PATCH', ...mariam, body: { notes: 'Late change' } })).status, 409)
  assert.equal((await request(`/medical-records/${note.id}/sign`, { method: 'POST', ...mariam })).status, 409)

  const addendum = await request(`/medical-records/${note.id}/addenda`, { method: 'POST', ...mariam, body: { text: 'Patient called to report better sleep.' } })
  assert.equal(addendum.status, 201)
  assert.equal(addendum.json.data.addenda.length, 1)
  assert.equal(addendum.json.data.addenda[0].authorName, 'Mariam Adel')
  assert.equal(addendum.json.data.notes, 'Explored triggers; set a sleep goal.')

  // Every access is in the audit log, which only owners and admins can read.
  assert.equal((await request('/audit-logs', mariam)).status, 403)
  const log = await request(`/audit-logs?patientId=${patientId}`, owner)
  assert.equal(log.status, 200)
  const actions = log.json.data.map((entry) => entry.action)
  for (const action of ['patient.create', 'record.create', 'record.view', 'record.update', 'record.sign', 'record.addendum']) {
    assert.ok(actions.includes(action), `audit log is missing ${action}`)
  }
  const ownerRead = log.json.data.find((entry) => entry.action === 'record.view' && entry.userName === 'Privacy Owner')
  assert.ok(ownerRead)
  assert.equal(ownerRead.patientName, 'Salma Nabil')
})

test('password reset by emailed link signs out old sessions', async () => {
  await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Reset User', email: 'reset-user@example.com', phone: '+201000000030', password: 'password123' },
  })
  const oldLogin = await request('/auth/login', { method: 'POST', body: { email: 'reset-user@example.com', password: 'password123' } })
  const oldToken = oldLogin.json.data.token

  // The response is the same whether or not the email has an account.
  const unknown = await request('/auth/forgot-password', { method: 'POST', body: { email: 'nobody@example.com' } })
  const known = await request('/auth/forgot-password', { method: 'POST', body: { email: 'reset-user@example.com' } })
  assert.equal(unknown.status, 200)
  assert.equal(known.status, 200)
  assert.equal(unknown.json.message, known.json.message)

  const stored = await User.findOne({ email: 'reset-user@example.com' }).select('+passwordResetTokenHash +passwordResetExpiresAt')
  assert.match(stored.passwordResetTokenHash, /^[a-f\d]{64}$/)
  assert.ok(stored.passwordResetExpiresAt > new Date())

  // Replace the emailed token with one the test knows; only its hash is stored.
  const token = crypto.randomBytes(32).toString('hex')
  stored.passwordResetTokenHash = crypto.createHash('sha256').update(token).digest('hex')
  await stored.save()

  const bad = await request('/auth/reset-password', { method: 'POST', body: { token: 'a'.repeat(64), password: 'newpassword1' } })
  assert.equal(bad.status, 400)

  await new Promise((resolve) => setTimeout(resolve, 1100))
  const reset = await request('/auth/reset-password', { method: 'POST', body: { token, password: 'newpassword1' } })
  assert.equal(reset.status, 200)
  // The link works only once.
  assert.equal((await request('/auth/reset-password', { method: 'POST', body: { token, password: 'another-pass1' } })).status, 400)

  assert.equal((await request('/auth/me', { token: oldToken })).status, 401)
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: 'reset-user@example.com', password: 'password123' } })).status, 401)
  const fresh = await request('/auth/login', { method: 'POST', body: { email: 'reset-user@example.com', password: 'newpassword1' } })
  assert.equal(fresh.status, 200)
  assert.equal((await request('/auth/me', { token: fresh.json.data.token })).status, 200)
})

test('signed-in users can change their name and password', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Change User', email: 'change-user@example.com', phone: '+201000000031', password: 'password123' },
  })
  const oldToken = register.json.data.token

  const renamed = await request('/auth/me', { method: 'PATCH', token: oldToken, body: { fullName: 'Changed Name' } })
  assert.equal(renamed.status, 200)
  assert.equal(renamed.json.data.user.fullName, 'Changed Name')

  const wrong = await request('/auth/change-password', {
    method: 'POST', token: oldToken, body: { currentPassword: 'not-it-123', newPassword: 'newpassword2' },
  })
  assert.equal(wrong.status, 400)
  assert.equal((await request('/auth/change-password', {
    method: 'POST', token: oldToken, body: { currentPassword: 'password123', newPassword: 'short' },
  })).status, 400)

  await new Promise((resolve) => setTimeout(resolve, 1100))
  const changed = await request('/auth/change-password', {
    method: 'POST', token: oldToken, body: { currentPassword: 'password123', newPassword: 'newpassword2' },
  })
  assert.equal(changed.status, 200)
  assert.equal((await request('/auth/me', { token: changed.json.data.token })).status, 200)
  assert.equal((await request('/auth/me', { token: oldToken })).status, 401)
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: 'change-user@example.com', password: 'newpassword2' } })).status, 200)
})

test('patient file: emergency contact, consents and risk flag', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'File Owner', email: 'file-owner@example.com', phone: '+201000000040', password: 'password123' },
  })
  const ownerToken = register.json.data.token
  const clinicId = (await request('/clinics', {
    method: 'POST',
    token: ownerToken,
    body: {
      name: 'File Clinic',
      slug: 'file-clinic',
      type: 'mental-health',
      phone: '+201000000041',
      email: 'file@clinic.test',
      address: 'Street 11',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id
  const owner = { token: ownerToken, clinicId }
  const psychiatryId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Adult Psychiatry', department: 'psychiatry' } })).json.data.id

  async function member(fullName, email, role, specialtyId) {
    await request('/staff', {
      method: 'POST',
      ...owner,
      body: { fullName, email, phone: '+201000000096', role, status: 'active', password: 'password123' },
    })
    if (specialtyId) {
      const [firstName, lastName] = fullName.split(' ')
      await request('/doctors', {
        method: 'POST',
        ...owner,
        body: { firstName, lastName, specialtyId, email, phone: '+201000000096', serviceIds: [] },
      })
    }
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId }
  }
  const doctor = await member('Ahmed Samir', 'ahmed@file.test', 'psychiatrist', psychiatryId)
  const outsider = await member('Karim Nabil', 'karim@file.test', 'psychiatrist', psychiatryId)
  const desk = await member('Front Desk', 'desk@file.test', 'receptionist')

  const created = await request('/patients', {
    method: 'POST',
    ...desk,
    body: {
      firstName: 'Laila',
      lastName: 'Mostafa',
      phone: '+201444444444',
      dateOfBirth: '1990-02-02',
      gender: 'female',
      address: '5 Nile St, Giza',
      emergencyContact: { name: 'Mona Mostafa', relationship: 'Mother', phone: '+201455555555' },
      referralSource: 'family',
    },
  })
  assert.equal(created.status, 201)
  const patientId = created.json.data.id
  assert.equal(created.json.data.emergencyContact.relationship, 'Mother')
  assert.equal(created.json.data.referralSource, 'family')
  assert.equal(created.json.data.riskFlag.level, 'none')

  // Search input is treated as text, not as a regular expression.
  assert.equal((await request('/patients?search=(', desk)).status, 200)

  // Reception records the signed treatment consent; it can be withdrawn but stays in history.
  const future = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  assert.equal((await request(`/patients/${patientId}/consents`, { method: 'POST', ...desk, body: { type: 'treatment', givenOn: future } })).status, 400)
  const consent = await request(`/patients/${patientId}/consents`, { method: 'POST', ...desk, body: { type: 'treatment', givenOn: '2026-11-30' } })
  assert.equal(consent.status, 201)
  assert.equal(consent.json.data.consents.length, 1)
  assert.equal(consent.json.data.consents[0].recordedByName, 'Front Desk')
  const consentId = consent.json.data.consents[0].id
  const withdrawn = await request(`/patients/${patientId}/consents/${consentId}/withdraw`, { method: 'POST', ...desk })
  assert.equal(withdrawn.status, 200)
  assert.ok(withdrawn.json.data.consents[0].withdrawnAt)
  assert.equal((await request(`/patients/${patientId}/consents/${consentId}/withdraw`, { method: 'POST', ...desk })).status, 409)

  // A psychiatric assessment with high suicide risk flags the patient.
  // (Clinicians write only for patients on their care team: Ahmed is Laila's primary psychiatrist.)
  const doctorId = (await request('/doctors/me', doctor)).json.data.id
  assert.equal((await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { primaryDoctorId: doctorId } })).status, 200)
  const assessment = await request('/medical-records', {
    method: 'POST',
    ...doctor,
    body: {
      patientId,
      type: 'psychiatric-assessment',
      date: '2026-12-01',
      reason: 'Low mood',
      risk: { suicide: 'high', notes: 'Active ideation; safety plan made with mother.' },
      diagnosis: 'Major depressive disorder',
    },
  })
  assert.equal(assessment.status, 201)

  const doctorView = await request(`/patients/${patientId}`, doctor)
  assert.equal(doctorView.json.data.riskFlag.level, 'high')
  assert.equal(doctorView.json.data.riskFlag.source, 'note')
  assert.equal(doctorView.json.data.riskFlag.note, 'Active ideation; safety plan made with mother.')
  assert.equal(doctorView.json.data.riskFlag.sourceRecordId, assessment.json.data.id)

  // Reception sees the level (to alert the clinician) but not the clinical reason.
  const deskView = await request(`/patients/${patientId}`, desk)
  assert.equal(deskView.json.data.riskFlag.level, 'high')
  assert.equal(deskView.json.data.riskFlag.note, undefined)

  // The file notes are clinical in a mental-health clinic: reception neither reads nor changes them.
  assert.equal((await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { notes: 'Responds well to CBT.' } })).status, 200)
  assert.equal((await request(`/patients/${patientId}`, desk)).json.data.notes, '')
  assert.equal((await request(`/patients/${patientId}`, { method: 'PATCH', ...desk, body: { notes: '' } })).status, 200)
  assert.equal((await request(`/patients/${patientId}`, doctor)).json.data.notes, 'Responds well to CBT.')
  const flagged = await request('/patients?risk=flagged', desk)
  assert.deepEqual(flagged.json.data.map((item) => item.id), [patientId])

  // An older note does not override the newer assessment.
  await request('/medical-records', {
    method: 'POST',
    ...doctor,
    body: { patientId, type: 'psychiatric-follow-up', date: '2026-11-15', risk: { suicide: 'none' }, diagnosis: 'Major depressive disorder' },
  })
  assert.equal((await request(`/patients/${patientId}`, doctor)).json.data.riskFlag.level, 'high')

  // Only a clinician on the care team can set the flag by hand.
  const body = { level: 'moderate', note: 'Called today, feeling safer; keep weekly check-ins.' }
  assert.equal((await request(`/patients/${patientId}/risk-flag`, { method: 'PUT', ...desk, body })).status, 403)
  assert.equal((await request(`/patients/${patientId}/risk-flag`, { method: 'PUT', ...owner, body })).status, 403)
  assert.equal((await request(`/patients/${patientId}/risk-flag`, { method: 'PUT', ...outsider, body })).status, 403)
  const manual = await request(`/patients/${patientId}/risk-flag`, { method: 'PUT', ...doctor, body })
  assert.equal(manual.status, 200)
  assert.equal(manual.json.data.riskFlag.level, 'moderate')
  assert.equal(manual.json.data.riskFlag.source, 'manual')
  assert.equal(manual.json.data.riskFlag.updatedByName, 'Ahmed Samir')

  const log = await request(`/audit-logs?patientId=${patientId}`, owner)
  const actions = log.json.data.map((entry) => entry.action)
  assert.ok(actions.includes('patient.consent'))
  assert.ok(actions.includes('patient.risk-flag'))
})

test('sessions: recurring series, online visits, session invoices and reminders', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Series Owner', email: 'series-owner@example.com', phone: '+201000000901', password: 'password123' },
  })
  const token = register.json.data.token
  const clinic = await request('/clinics', {
    method: 'POST',
    token,
    body: {
      name: 'Series Clinic',
      slug: 'series-clinic',
      type: 'mental-health',
      phone: '+201000000902',
      email: 'series@clinic.test',
      address: 'Street 9',
      city: 'Cairo',
      country: 'Egypt',
    },
  })
  const clinicId = clinic.json.data.clinic.id
  const as = { token, clinicId }

  const specialty = await request('/specialties', { method: 'POST', ...as, body: { name: 'Individual Therapy', department: 'therapy' } })
  const specialtyId = specialty.json.data.id
  const service = await request('/services', {
    method: 'POST',
    ...as,
    body: { specialtyId, name: 'Therapy session', durationMinutes: 50, price: 400 },
  })
  const serviceId = service.json.data.id
  const doctor = await request('/doctors', {
    method: 'POST',
    ...as,
    body: { firstName: 'Nour', lastName: 'Said', specialtyId, email: 'nour@series.clinic', phone: '+201000000903', serviceIds: [serviceId] },
  })
  const doctorId = doctor.json.data.id
  const patient = await request('/patients', {
    method: 'POST',
    ...as,
    body: { firstName: 'Salma', lastName: 'Fathy', phone: '+201000000904', email: 'salma@example.com', dateOfBirth: '1995-04-01', gender: 'female' },
  })
  const patientId = patient.json.data.id
  const other = await request('/patients', {
    method: 'POST',
    ...as,
    body: { firstName: 'Karim', lastName: 'Adel', phone: '+201000000905', dateOfBirth: '1990-01-01', gender: 'male' },
  })
  const session = { patientId, doctorId, specialtyId, serviceId, startTime: '10:00', status: 'confirmed' }

  // Another patient already holds the third week's slot.
  const blocker = await request('/appointments', {
    method: 'POST',
    ...as,
    body: { ...session, patientId: other.json.data.id, date: '2027-01-18' },
  })
  assert.equal(blocker.status, 201)

  const badLink = await request('/appointments', {
    method: 'POST',
    ...as,
    body: { ...session, date: '2027-01-04', mode: 'online', meetingUrl: 'javascript:alert(1)' },
  })
  assert.equal(badLink.status, 400)

  const series = await request('/appointments/series', {
    method: 'POST',
    ...as,
    body: {
      ...session,
      date: '2027-01-04',
      mode: 'online',
      meetingUrl: 'https://meet.example.com/salma',
      repeat: { every: 'week', count: 4 },
    },
  })
  assert.equal(series.status, 201)
  assert.deepEqual(series.json.data.created.map((item) => item.date), ['2027-01-04', '2027-01-11', '2027-01-25'])
  assert.deepEqual(series.json.data.skipped.map((item) => item.date), ['2027-01-18'])
  assert.ok(series.json.data.created.every((item) => item.seriesId === series.json.data.seriesId && item.mode === 'online'))
  assert.equal(series.json.data.created[0].meetingUrl, 'https://meet.example.com/salma')
  const [first, second, fourth] = series.json.data.created

  // Reminders go to patients with an email, once, within the clinic's window (24h by default).
  // 12:00 UTC on 3 Jan is 14:00 in Cairo, so only the 4 Jan session is due.
  await sendDueReminders(new Date('2027-01-03T12:00:00Z'))
  const reminded = await Appointment.findById(first.id)
  assert.ok(reminded.reminderSentAt)
  assert.equal((await Appointment.findById(second.id)).reminderSentAt, null)
  await sendDueReminders(new Date('2027-01-03T13:00:00Z'))
  assert.equal((await Appointment.findById(first.id)).reminderSentAt.getTime(), reminded.reminderSentAt.getTime())

  // Two runs at once (say, two server instances) still remind only once.
  await Appointment.updateOne({ _id: first.id }, { reminderSentAt: null })
  const logInfo = console.info
  let reminderMails = 0
  console.info = (message, ...rest) => {
    if (String(message).includes('Appointment reminder')) reminderMails += 1
    else logInfo(message, ...rest)
  }
  try {
    const runs = await Promise.all([
      sendDueReminders(new Date('2027-01-03T12:00:00Z')),
      sendDueReminders(new Date('2027-01-03T12:00:00Z')),
    ])
    assert.equal(runs[0] + runs[1], 1)
  } finally {
    console.info = logInfo
  }
  assert.equal(reminderMails, 1)
  assert.ok((await Appointment.findById(first.id)).reminderSentAt)

  const noEmail = await request(`/appointments/${blocker.json.data.id}/remind`, { method: 'POST', ...as })
  assert.equal(noEmail.status, 400)
  const manual = await request(`/appointments/${second.id}/remind`, { method: 'POST', ...as })
  assert.equal(manual.status, 200)
  assert.ok(manual.json.data.reminderSentAt)

  // Moving a session means the patient is reminded again.
  const moved = await request(`/appointments/${second.id}`, { method: 'PATCH', ...as, body: { startTime: '11:00' } })
  assert.equal(moved.status, 200)
  assert.equal(moved.json.data.reminderSentAt, null)
  assert.equal(moved.json.data.meetingUrl, 'https://meet.example.com/salma')

  // Cancelling "this and following" leaves earlier sessions alone.
  const cancelled = await request(`/appointments/${second.id}/cancel`, { method: 'POST', ...as, body: { scope: 'following' } })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.json.meta.cancelled, 2)
  assert.equal((await Appointment.findById(first.id)).status, 'confirmed')
  assert.equal((await Appointment.findById(fourth.id)).status, 'cancelled')
  const lateReminder = await request(`/appointments/${fourth.id}/remind`, { method: 'POST', ...as })
  assert.equal(lateReminder.status, 409)

  // The patient is told about cancelled sessions, unless the clinic turns it off.
  const notice = cancellationMessage({
    clinic: { name: 'Calm Clinic', phone: '01000000000' },
    patient: { firstName: 'Salma' },
    appointments: [await Appointment.findById(second.id), await Appointment.findById(fourth.id)],
  })
  assert.match(notice.subject, /Appointment cancelled/)
  assert.match(notice.text, /The following appointments/)
  assert.equal(notice.text.match(/^- /gm).length, 4)
  const settings = await request('/clinics/current', {
    method: 'PATCH',
    ...as,
    body: { reminders: { enabled: true, hoursBefore: 24, cancellationEmail: false } },
  })
  assert.equal(settings.status, 200)
  assert.equal(settings.json.data.reminders.cancellationEmail, false)

  // A cancelled session can be brought back unless its slot was taken meanwhile.
  const takeover = await request('/appointments', {
    method: 'POST',
    ...as,
    body: { ...session, patientId: other.json.data.id, date: second.date, startTime: '11:00' },
  })
  assert.equal(takeover.status, 201)
  const clash = await request(`/appointments/${second.id}/status`, { method: 'PATCH', ...as, body: { status: 'confirmed' } })
  assert.equal(clash.status, 409)
  await Appointment.updateOne({ _id: fourth.id }, { reminderSentAt: new Date() })
  const restored = await request(`/appointments/${fourth.id}/status`, { method: 'PATCH', ...as, body: { status: 'confirmed' } })
  assert.equal(restored.status, 200)
  assert.equal(restored.json.data.reminderSentAt, null)
  await request(`/appointments/${fourth.id}/status`, { method: 'PATCH', ...as, body: { status: 'cancelled' } })

  // Completed sessions wait to be invoiced, once each, at the service price.
  await request(`/appointments/${first.id}/status`, { method: 'PATCH', ...as, body: { status: 'completed' } })
  const unbilled = await request('/invoices/unbilled', as)
  assert.equal(unbilled.status, 200)
  assert.deepEqual(unbilled.json.data.map((item) => item.appointmentId), [first.id])
  assert.equal(unbilled.json.data[0].price, 400)

  const invoice = await request('/invoices/from-appointment', { method: 'POST', ...as, body: { appointmentId: first.id } })
  assert.equal(invoice.status, 201)
  assert.match(invoice.json.data.number, /^INV-\d{4}-0001$/)
  assert.equal(invoice.json.data.appointmentId, first.id)
  assert.equal(invoice.json.data.total, 400)

  const again = await request('/invoices/from-appointment', { method: 'POST', ...as, body: { appointmentId: first.id } })
  assert.equal(again.status, 409)
  const cancelledSession = await request('/invoices/from-appointment', { method: 'POST', ...as, body: { appointmentId: fourth.id } })
  assert.equal(cancelledSession.status, 409)
  assert.equal((await request('/invoices/unbilled', as)).json.data.length, 0)

  const byAppointment = await request(`/invoices?appointmentId=${first.id}`, as)
  assert.equal(byAppointment.json.data.length, 1)

  // Cancelling the invoice (with a reason; a plain status change is refused) puts the session back on the list.
  const plainVoid = await request(`/invoices/${invoice.json.data.id}`, { method: 'PATCH', ...as, body: { status: 'void' } })
  assert.equal(plainVoid.status, 400)
  await request(`/invoices/${invoice.json.data.id}/void`, { method: 'POST', ...as, body: { reason: 'Wrong session' } })
  assert.equal((await request('/invoices/unbilled', as)).json.data.length, 1)

  const manualInvoice = await request('/invoices', {
    method: 'POST',
    ...as,
    body: { patientId, issuedOn: '2027-01-05', dueOn: '2027-01-12', items: [{ description: 'Report', quantity: 1, unitPrice: 150 }] },
  })
  assert.equal(manualInvoice.status, 201)
  assert.match(manualInvoice.json.data.number, /^INV-2027-0001$/)
})

test('questionnaires: PHQ-9 and GAD-7 scoring, care team access, patient links and the safety item', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Measures Owner', email: 'measures-owner@example.com', phone: '+201000000950', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  const clinic = await request('/clinics', {
    method: 'POST',
    ...owner,
    body: {
      name: 'Measures Clinic',
      slug: 'measures-clinic',
      type: 'mental-health',
      phone: '+201000000951',
      email: 'measures@clinic.test',
      address: 'Street 11',
      city: 'Cairo',
      country: 'Egypt',
    },
  })
  owner.clinicId = clinic.json.data.clinic.id
  const therapyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'CBT', department: 'therapy' } })).json.data.id

  async function member(fullName, email, role) {
    await request('/staff', {
      method: 'POST',
      ...owner,
      body: { fullName, email, phone: '+201000000952', role, status: 'active', password: 'password123' },
    })
    if (role === 'therapist') {
      const [firstName, lastName] = fullName.split(' ')
      await request('/doctors', {
        method: 'POST',
        ...owner,
        body: { firstName, lastName, specialtyId: therapyId, email, phone: '+201000000952', serviceIds: [] },
      })
    }
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    const session = { token: login.json.data.token, clinicId: owner.clinicId }
    if (role !== 'therapist') return session
    return { ...session, doctorId: (await request('/doctors/me', session)).json.data.id }
  }
  const nada = await member('Nada Kamal', 'nada@measures.test', 'therapist')
  const outsider = await member('Tarek Fouad', 'tarek@measures.test', 'therapist')
  const desk = await member('Front Desk', 'desk@measures.test', 'receptionist')

  const patientId = (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Mona', lastName: 'Ali', phone: '+201000000953', dateOfBirth: '1992-03-03', gender: 'female' },
  })).json.data.id
  await Appointment.create({
    clinicId: owner.clinicId,
    patientId,
    doctorId: nada.doctorId,
    specialtyId: therapyId,
    serviceId: new mongoose.Types.ObjectId(),
    department: 'therapy',
    date: '2026-12-05',
    startTime: '10:00',
    endTime: '10:50',
    startAt: new Date('2026-12-05T10:00:00.000Z'),
    endAt: new Date('2026-12-05T10:50:00.000Z'),
    status: 'confirmed',
    source: 'reception',
    bookingReference: 'MEAS-0001',
  })

  // Scoring and severity bands.
  const phq = await request('/measures', {
    method: 'POST',
    ...nada,
    body: { patientId, measure: 'phq9', answers: [2, 2, 2, 1, 1, 2, 1, 1, 0], takenOn: '2026-12-05' },
  })
  assert.equal(phq.status, 201)
  assert.equal(phq.json.data.score, 12)
  assert.equal(phq.json.data.severity, 'moderate')
  assert.equal(phq.json.data.source, 'clinician')
  const gad = await request('/measures', {
    method: 'POST',
    ...nada,
    body: { patientId, measure: 'gad7', answers: [3, 3, 3, 3, 3, 3, 3], takenOn: '2026-12-05' },
  })
  assert.equal(gad.json.data.score, 21)
  assert.equal(gad.json.data.severity, 'severe')
  const wrongLength = await request('/measures', {
    method: 'POST',
    ...nada,
    body: { patientId, measure: 'gad7', answers: [1, 1, 1], takenOn: '2026-12-05' },
  })
  assert.equal(wrongLength.status, 400)

  // Clinical data: the care team and owners read it; others don't.
  assert.equal((await request(`/measures?patientId=${patientId}`, nada)).json.data.length, 2)
  assert.equal((await request(`/measures?patientId=${patientId}`, owner)).json.data.length, 2)
  assert.equal((await request(`/measures?patientId=${patientId}`, outsider)).json.data.length, 0)
  assert.equal((await request(`/measures/${phq.json.data.id}`, outsider)).status, 404)
  assert.equal((await request(`/measures?patientId=${patientId}`, desk)).status, 403)
  assert.equal((await request('/measures', { method: 'POST', ...outsider, body: { patientId, measure: 'gad7', answers: [0, 0, 0, 0, 0, 0, 0], takenOn: '2026-12-05' } })).status, 404)
  assert.ok(await AuditLog.findOne({ clinicId: owner.clinicId, action: 'measure.list', patientId }))

  // A link the patient fills in at home, once.
  const link = await request('/measures/requests', { method: 'POST', ...nada, body: { patientId, measures: ['phq9', 'gad7'] } })
  assert.equal(link.status, 201)
  const token = link.json.data.token
  assert.ok(token.length >= 30)
  assert.equal((await request(`/measures/requests?patientId=${patientId}`, nada)).json.data[0].token, undefined)

  const publicView = await request(`/public/measures/${token}`)
  assert.equal(publicView.status, 200)
  assert.deepEqual(publicView.json.data.measures, ['phq9', 'gad7'])
  assert.equal(publicView.json.data.status, 'open')
  assert.equal(publicView.json.data.clinic.name, 'Measures Clinic')
  assert.equal(publicView.json.data.patientId, undefined)

  const missing = await request(`/public/measures/${token}`, { method: 'POST', body: { answers: { phq9: [0, 0, 0, 0, 0, 0, 0, 0, 0] } } })
  assert.equal(missing.status, 400)

  // A positive answer on item 9 raises the risk flag for the care team.
  const submitted = await request(`/public/measures/${token}`, {
    method: 'POST',
    body: { answers: { phq9: [1, 1, 1, 1, 1, 1, 1, 1, 2], gad7: [1, 1, 1, 1, 1, 1, 1] } },
  })
  assert.equal(submitted.status, 201)
  assert.equal(submitted.json.data.safetyConcern, true)
  const patient = await request(`/patients/${patientId}`, nada)
  assert.equal(patient.json.data.riskFlag.level, 'moderate')
  assert.equal(patient.json.data.riskFlag.source, 'measure')
  const fromPatient = (await request(`/measures?patientId=${patientId}&measure=phq9`, nada)).json.data.find((item) => item.source === 'patient')
  assert.equal(fromPatient.score, 10)
  assert.equal(fromPatient.safetyAnswer, 2)

  assert.equal((await request(`/public/measures/${token}`, { method: 'POST', body: { answers: { phq9: [0, 0, 0, 0, 0, 0, 0, 0, 0], gad7: [0, 0, 0, 0, 0, 0, 0] } } })).status, 410)
  assert.equal((await request(`/public/measures/${token}`)).json.data.status, 'completed')
  assert.equal((await request('/public/measures/not-a-real-token-at-all-000000')).status, 404)

  // Cancelled links stop working.
  const second = await request('/measures/requests', { method: 'POST', ...nada, body: { patientId, measures: ['gad7'] } })
  await request(`/measures/requests/${second.json.data.id}/cancel`, { method: 'POST', ...nada })
  assert.equal((await request(`/public/measures/${second.json.data.token}`)).json.data.status, 'cancelled')
})

test('patient import: preview, duplicates, incomplete files and owner-only access', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Import Owner', email: 'import-owner@example.com', phone: '+201000000070', password: 'password123' },
  })
  const ownerToken = register.json.data.token
  const clinicId = (await request('/clinics', {
    method: 'POST',
    token: ownerToken,
    body: {
      name: 'Import Clinic',
      slug: 'import-clinic',
      type: 'mental-health',
      phone: '+201000000071',
      email: 'import@clinic.test',
      address: 'Street 12',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id
  const owner = { token: ownerToken, clinicId }

  await request('/staff', {
    method: 'POST',
    ...owner,
    body: { fullName: 'Import Desk', email: 'desk@import.test', phone: '+201000000072', role: 'receptionist', status: 'active', password: 'password123' },
  })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@import.test', password: 'password123' } })).json.data.token, clinicId }

  const existing = await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Old', lastName: 'Patient', phone: '01011111111', dateOfBirth: '1980-01-01', gender: 'male' },
  })
  assert.equal(existing.status, 201)

  const rows = [
    { line: 2, fullName: 'منى أحمد سالم', phone: '1022222222', dateOfBirth: '21/05/1990', gender: 'أنثى' },
    { line: 3, firstName: 'old', lastName: 'Patient', phone: '+20 101 111 1111' },
    { line: 4, fullName: 'Hany Adel', phone: '01033333333' },
    { line: 5, fullName: 'Hany  Adel', phone: '01033333333' },
    { line: 6, fullName: 'NoPhone Person', phone: '' },
    // His sister shares the phone: a patient of her own.
    { line: 7, fullName: 'Sara Adel', phone: '01033333333' },
  ]

  const forbidden = await request('/patients/import', { method: 'POST', ...desk, body: { rows, dryRun: true } })
  assert.equal(forbidden.status, 403)

  const preview = await request('/patients/import', { method: 'POST', ...owner, body: { rows, dryRun: true } })
  assert.equal(preview.status, 200)
  assert.equal(preview.json.data.ready, 3)
  assert.equal(preview.json.data.duplicates, 2)
  assert.equal(preview.json.data.invalid, 1)
  assert.equal(preview.json.data.incomplete, 2)
  assert.deepEqual(preview.json.data.rows.map((row) => row.status), ['ready', 'duplicate', 'ready', 'duplicate', 'invalid', 'ready'])
  assert.equal(preview.json.data.rows[1].duplicateOf, 'existing')
  assert.equal(preview.json.data.rows[3].duplicateOf, 'file')
  assert.deepEqual(preview.json.data.rows[4].errors, ['phone'])
  assert.equal((await request('/patients', owner)).json.data.length, 1, 'a preview saves nothing')

  const run = await request('/patients/import', { method: 'POST', ...owner, body: { rows } })
  assert.equal(run.status, 201)
  assert.equal(run.json.data.created, 3)

  const patients = (await request('/patients?limit=50', owner)).json.data
  assert.equal(patients.length, 4)
  const mona = patients.find((item) => item.phone === '01022222222')
  assert.equal(mona.firstName, 'منى')
  assert.equal(mona.lastName, 'أحمد سالم')
  assert.equal(mona.dateOfBirth, '1990-05-21')
  assert.equal(mona.gender, 'female')
  const hany = patients.find((item) => item.firstName === 'Hany')
  assert.equal(hany.dateOfBirth, '')
  assert.equal(hany.gender, '')

  // Running the same file again adds nobody.
  const again = await request('/patients/import', { method: 'POST', ...owner, body: { rows } })
  assert.equal(again.json.data.created, 0)

  const logs = (await request('/audit-logs?limit=100', owner)).json.data
  assert.ok(logs.some((entry) => entry.action === 'patient.import'))
})

test('reports: dashboard and summary are computed on the server and follow roles', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Report Owner', email: 'report-owner@example.com', phone: '+201000000080', password: 'password123' },
  })
  const ownerToken = register.json.data.token
  const clinicId = (await request('/clinics', {
    method: 'POST',
    token: ownerToken,
    body: {
      name: 'Report Clinic',
      slug: 'report-clinic',
      type: 'mental-health',
      phone: '+201000000081',
      email: 'report@clinic.test',
      address: 'Street 13',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id
  const owner = { token: ownerToken, clinicId }

  async function member(email, role) {
    await request('/staff', {
      method: 'POST',
      ...owner,
      body: { fullName: `${role} Member`, email, phone: '+201000000082', role, status: 'active', password: 'password123' },
    })
    return { token: (await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })).json.data.token, clinicId }
  }
  const accountant = await member('accountant@report.test', 'accountant')
  const therapist = await member('therapist@report.test', 'therapist')
  const receptionist = await member('reception@report.test', 'receptionist')

  await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Rana', lastName: 'Fathy', phone: '01066666666', dateOfBirth: '1992-03-03', gender: 'female' },
  })

  const ownerView = await request('/reports/dashboard', owner)
  assert.equal(ownerView.status, 200)
  assert.equal(ownerView.json.data.totalPatients, 1)
  assert.equal(ownerView.json.data.appointmentTrend.length, 7)
  assert.equal(ownerView.json.data.revenueTrend.length, 6)
  assert.equal(typeof ownerView.json.data.monthRevenue, 'number')

  // A therapist sees the clinic's activity but not its revenue.
  const therapistView = await request('/reports/dashboard', therapist)
  assert.equal(therapistView.status, 200)
  assert.equal(therapistView.json.data.monthRevenue, null)
  assert.equal(therapistView.json.data.revenueTrend, null)

  // The receptionist takes payments but does not see revenue totals or reports.
  const receptionView = await request('/reports/dashboard', receptionist)
  assert.equal(receptionView.status, 200)
  assert.equal(receptionView.json.data.monthRevenue, null)
  assert.equal(receptionView.json.data.revenueTrend, null)
  assert.equal((await request('/reports/summary', receptionist)).status, 403)

  // The accountant sees revenue but no patient names.
  const accountantView = await request('/reports/dashboard', accountant)
  assert.equal(typeof accountantView.json.data.monthRevenue, 'number')
  assert.deepEqual(accountantView.json.data.upcoming, [])

  const report = await request('/reports/summary?range=90d', accountant)
  assert.equal(report.status, 200)
  assert.equal(report.json.data.range, '90d')
  // One bar per calendar month the 90 days touch (3 or 4), the first one being the range's start.
  const { from, to, revenueTrend } = report.json.data
  const monthIndex = (date) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7))
  assert.equal(revenueTrend.length, monthIndex(to) - monthIndex(from) + 1)
  assert.ok(revenueTrend.length === 3 || revenueTrend.length === 4)
  assert.equal(revenueTrend.reduce((sum, row) => sum + row.value, 0), report.json.data.revenue)
  assert.equal(report.json.data.newPatients, 1)
  assert.deepEqual(report.json.data.patientsByStatus, [
    { status: 'active', value: 1 },
    { status: 'inactive', value: 0 },
  ])

  assert.equal((await request('/reports/summary', therapist)).status, 403)
  assert.equal((await request('/reports/summary?range=7d', owner)).status, 400)
})

test('deletes: role limits, history checks and audit', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Delete Owner', email: 'delete-owner@example.com', phone: '+201000000090', password: 'password123' },
  })
  const ownerToken = register.json.data.token
  const ownerId = register.json.data.user.id
  const clinicId = (await request('/clinics', {
    method: 'POST',
    token: ownerToken,
    body: {
      name: 'Delete Clinic',
      slug: 'delete-clinic',
      type: 'mental-health',
      phone: '+201000000091',
      email: 'delete@clinic.test',
      address: 'Street 14',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id
  const owner = { token: ownerToken, clinicId }

  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Adult Psychiatry', department: 'psychiatry' } })).json.data.id
  const serviceId = (await request('/services', {
    method: 'POST', ...owner, body: { specialtyId, name: 'Consultation', durationMinutes: 30, price: 500 },
  })).json.data.id
  const doctorBody = { firstName: 'Hany', lastName: 'Saad', specialtyId, email: 'hany@delete.clinic', phone: '+201000000092', serviceIds: [serviceId] }
  const doctorId = (await request('/doctors', { method: 'POST', ...owner, body: doctorBody })).json.data.id
  const spareDoctorId = (await request('/doctors', {
    method: 'POST', ...owner, body: { ...doctorBody, firstName: 'Spare', email: 'spare@delete.clinic' },
  })).json.data.id
  const patientBody = { firstName: 'Mona', lastName: 'Ali', phone: '+201000000093', dateOfBirth: '1990-01-01', gender: 'female' }
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: patientBody })).json.data.id
  const sparePatientId = (await request('/patients', {
    method: 'POST', ...owner, body: { ...patientBody, firstName: 'Spare', phone: '+201000000094' },
  })).json.data.id

  await request('/staff', {
    method: 'POST', ...owner,
    body: { fullName: 'Desk Member', email: 'desk@delete.test', phone: '+201000000095', role: 'receptionist', status: 'active', password: 'password123' },
  })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@delete.test', password: 'password123' } })).json.data.token, clinicId }

  const booking = { patientId, doctorId, specialtyId, serviceId, startTime: '11:00', status: 'confirmed' }
  const appointment = (await request('/appointments', { method: 'POST', ...owner, body: { ...booking, date: '2027-02-01' } })).json.data
  const mistaken = (await request('/appointments', { method: 'POST', ...owner, body: { ...booking, date: '2027-02-02' } })).json.data
  // A visit still to come can't be marked a no-show (same weekday as above, far ahead).
  const ahead = (await request('/appointments', { method: 'POST', ...owner, body: { ...booking, date: '2098-02-03' } })).json.data
  assert.equal((await request(`/appointments/${ahead.id}/status`, { method: 'PATCH', ...owner, body: { status: 'no-show' } })).status, 409)
  assert.equal((await request(`/appointments/${ahead.id}`, { method: 'DELETE', ...owner })).status, 200)

  // Reception can remove a booking made by mistake, but not patients or clinicians.
  assert.equal((await request(`/appointments/${mistaken.id}`, { method: 'DELETE', ...desk })).status, 200)
  assert.equal((await request(`/patients/${sparePatientId}`, { method: 'DELETE', ...desk })).status, 403)

  // Records with no history are deleted; the rest are kept.
  assert.equal((await request(`/patients/${sparePatientId}`, { method: 'DELETE', ...owner })).status, 200)
  // The audit log still names a patient after the file is deleted.
  const deletion = (await request(`/audit-logs?patientId=${sparePatientId}&action=patient.delete`, owner)).json.data
  assert.equal(deletion.length, 1)
  assert.equal(deletion[0].patientName, 'Spare Ali')
  assert.equal((await request(`/patients/${patientId}`, { method: 'DELETE', ...owner })).status, 409)
  assert.equal((await request(`/doctors/${spareDoctorId}`, { method: 'DELETE', ...owner })).status, 200)

  const invoice = (await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: appointment.id } })).json.data
  assert.equal((await request(`/appointments/${appointment.id}`, { method: 'DELETE', ...owner })).status, 409)
  const payment = (await request('/payments', {
    method: 'POST', ...owner, body: { invoiceId: invoice.id, amount: 200, method: 'instapay', paidOn: '2027-02-01' },
  })).json.data
  assert.equal((await request(`/invoices/${invoice.id}`, { method: 'DELETE', ...owner })).status, 409)
  assert.equal((await request(`/payments/${payment.id}`, { method: 'DELETE', ...desk })).status, 403)
  assert.equal((await request(`/payments/${payment.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request(`/invoices/${invoice.id}`, owner)).json.data.status, 'open')
  assert.equal((await request(`/invoices/${invoice.id}`, { method: 'DELETE', ...owner })).status, 200)
  // The deleted invoice's number is never given out again.
  const after = (await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: appointment.id } })).json.data
  assert.notEqual(after.number, invoice.number)
  // The owner wipes an invoice with its payments in one go; reception cannot.
  await request('/payments', { method: 'POST', ...owner, body: { invoiceId: after.id, amount: 100, method: 'cash', paidOn: '2027-02-01' } })
  assert.equal((await request(`/invoices/${after.id}/with-payments`, { method: 'DELETE', ...desk })).status, 403)
  const wiped = await request(`/invoices/${after.id}/with-payments`, { method: 'DELETE', ...owner })
  assert.equal(wiped.status, 200)
  assert.equal(wiped.json.data.payments, 1)
  assert.equal((await request(`/invoices/${after.id}`, owner)).status, 404)
  assert.equal((await request(`/appointments/${appointment.id}`, { method: 'DELETE', ...owner })).status, 200)

  // The owner cannot be removed; other staff can.
  const staff = (await request('/staff', owner)).json.data
  const ownerMembership = staff.find((item) => item.userId === ownerId || item.role === 'owner')
  const deskMembership = staff.find((item) => item.role === 'receptionist')
  assert.equal((await request(`/staff/${ownerMembership.id}`, { method: 'DELETE', ...owner })).status, 409)
  // The owner edits their own name and phone (the staff form sends no role or status for them).
  const ownerEdit = await request(`/staff/${ownerMembership.id}`, { method: 'PATCH', ...owner, body: { fullName: ownerMembership.fullName, ...(ownerMembership.phone ? { phone: ownerMembership.phone } : {}) } })
  assert.equal(ownerEdit.status, 200)
  assert.equal(ownerEdit.json.data.role, 'owner')
  assert.equal((await request(`/staff/${deskMembership.id}`, { method: 'DELETE', ...owner })).status, 200)
  assert.equal((await request('/patients', desk)).status, 403)

  // Patient deletes are recorded in the activity log.
  assert.equal(await AuditLog.countDocuments({ clinicId, action: 'patient.delete' }), 1)
})

test('finance: discounts, refunds, cancelled invoices, expenses, profit and clinician earnings', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Finance Owner', email: 'finance-owner@example.com', phone: '+201000000300', password: 'password123' },
  })
  const token = register.json.data.token
  const clinicId = (await request('/clinics', {
    method: 'POST',
    token,
    body: {
      name: 'Finance Clinic',
      slug: 'finance-clinic',
      type: 'mental-health',
      phone: '+201000000301',
      email: 'finance@clinic.test',
      address: 'Street 30',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id
  const as = { token, clinicId }

  const specialtyId = (await request('/specialties', { method: 'POST', ...as, body: { name: 'Therapy', department: 'therapy' } })).json.data.id
  const serviceId = (await request('/services', {
    method: 'POST',
    ...as,
    body: { specialtyId, name: 'Session', durationMinutes: 50, price: 500 },
  })).json.data.id
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...as,
    body: { firstName: 'Mona', lastName: 'Ali', specialtyId, email: 'mona@finance.clinic', phone: '+201000000302', serviceIds: [serviceId] },
  })).json.data.id
  const patientId = (await request('/patients', {
    method: 'POST',
    ...as,
    body: { firstName: 'Omar', lastName: 'Hany', phone: '+201000000303', dateOfBirth: '1992-02-02', gender: 'male' },
  })).json.data.id

  // The clinician's share is set by finance roles and never shown on the doctor record.
  const share = await request(`/finance/shares/${doctorId}`, { method: 'PUT', ...as, body: { type: 'percent', value: 40 } })
  assert.equal(share.status, 200)
  const doctorView = await request(`/doctors/${doctorId}`, as)
  assert.equal(doctorView.json.data.share, undefined)

  const book = async (date) => {
    const created = await request('/appointments', {
      method: 'POST',
      ...as,
      body: { patientId, doctorId, specialtyId, serviceId, date, startTime: '10:00', status: 'confirmed' },
    })
    assert.equal(created.status, 201)
    await request(`/appointments/${created.json.data.id}/status`, { method: 'PATCH', ...as, body: { status: 'completed' } })
    return created.json.data.id
  }
  const first = await book('2027-03-01')
  const second = await book('2027-03-08')
  await book('2027-03-15') // completed but never invoiced

  // A discount lowers what is owed; payments can't exceed it.
  const invoice = (await request('/invoices/from-appointment', { method: 'POST', ...as, body: { appointmentId: first } })).json.data
  const discounted = await request(`/invoices/${invoice.id}`, { method: 'PATCH', ...as, body: { discount: 100 } })
  assert.equal(discounted.status, 200)
  assert.equal(discounted.json.data.subtotal, 500)
  assert.equal(discounted.json.data.total, 400)
  const tooMuchDiscount = await request(`/invoices/${invoice.id}`, { method: 'PATCH', ...as, body: { discount: 900 } })
  assert.equal(tooMuchDiscount.status, 400)
  const overpay = await request('/payments', { method: 'POST', ...as, body: { invoiceId: invoice.id, amount: 450, method: 'cash', paidOn: '2027-03-01' } })
  assert.equal(overpay.status, 409)
  const paid = await request('/payments', { method: 'POST', ...as, body: { invoiceId: invoice.id, amount: 400, method: 'cash', paidOn: '2027-03-01' } })
  assert.equal(paid.status, 201)
  assert.equal((await request(`/invoices/${invoice.id}`, as)).json.data.status, 'paid')

  // A partial refund reopens the invoice and is subtracted from income.
  const refund = await request(`/payments/${paid.json.data.id}/refund`, {
    method: 'POST',
    ...as,
    body: { amount: 150, paidOn: '2027-03-02', reason: 'Session cut short' },
  })
  assert.equal(refund.status, 201)
  assert.equal(refund.json.data.kind, 'refund')
  assert.equal((await request(`/invoices/${invoice.id}`, as)).json.data.status, 'partial')
  const overRefund = await request(`/payments/${paid.json.data.id}/refund`, {
    method: 'POST',
    ...as,
    body: { amount: 300, paidOn: '2027-03-02', reason: 'Too much' },
  })
  assert.equal(overRefund.status, 409)
  const deletePaid = await request(`/payments/${paid.json.data.id}`, { method: 'DELETE', ...as })
  assert.equal(deletePaid.status, 409)

  // An invoice with money on it can't be cancelled; an unpaid one can, with a reason, and stops counting.
  const blocked = await request(`/invoices/${invoice.id}/void`, { method: 'POST', ...as, body: { reason: 'Mistake' } })
  assert.equal(blocked.status, 409)
  const secondInvoice = (await request('/invoices/from-appointment', { method: 'POST', ...as, body: { appointmentId: second } })).json.data
  const voided = await request(`/invoices/${secondInvoice.id}/void`, { method: 'POST', ...as, body: { reason: 'Billed by mistake' } })
  assert.equal(voided.status, 200)
  assert.equal(voided.json.data.status, 'void')
  assert.equal(voided.json.data.voidReason, 'Billed by mistake')
  const payVoid = await request('/payments', { method: 'POST', ...as, body: { invoiceId: secondInvoice.id, amount: 100, method: 'cash', paidOn: '2027-03-09' } })
  assert.equal(payVoid.status, 409)
  const editVoid = await request(`/invoices/${secondInvoice.id}`, { method: 'PATCH', ...as, body: { discount: 10 } })
  assert.equal(editVoid.status, 409)
  // The session can be billed again once its invoice is cancelled.
  const rebill = await request('/invoices/from-appointment', { method: 'POST', ...as, body: { appointmentId: second } })
  assert.equal(rebill.status, 201)

  // Expenses and profit.
  const expense = await request('/finance/expenses', {
    method: 'POST',
    ...as,
    body: { category: 'rent', description: 'March rent', amount: 120, paidOn: '2027-03-05' },
  })
  assert.equal(expense.status, 201)
  await request('/finance/expenses', {
    method: 'POST',
    ...as,
    body: { category: 'supplies', description: 'Paper', amount: 30, paidOn: '2027-04-01' },
  })
  const march = { from: '2027-03-01', to: '2027-03-31' }
  const expenses = await request(`/finance/expenses?from=${march.from}&to=${march.to}`, as)
  assert.deepEqual(expenses.json.data.map((item) => item.description), ['March rent'])
  const profit = await request(`/finance/profit?from=${march.from}&to=${march.to}`, as)
  assert.equal(profit.status, 200)
  assert.equal(profit.json.data.received, 400)
  assert.equal(profit.json.data.refunded, 150)
  assert.equal(profit.json.data.income, 250)
  assert.equal(profit.json.data.expenses, 120)
  assert.equal(profit.json.data.net, 130)

  // Earnings: 40% of invoiced sessions after discount; the uninvoiced one is counted but not paid.
  const earnings = await request(`/finance/earnings?from=${march.from}&to=${march.to}`, as)
  assert.equal(earnings.status, 200)
  const mona = earnings.json.data.clinicians.find((row) => row.doctorId === doctorId)
  assert.equal(mona.sessions, 3)
  assert.equal(mona.unbilledSessions, 1)
  assert.equal(mona.revenue, 900)
  assert.equal(mona.earned, 360)
  await request(`/finance/shares/${doctorId}`, { method: 'PUT', ...as, body: { type: 'fixed', value: 150 } })
  const fixed = await request(`/finance/earnings?from=${march.from}&to=${march.to}`, as)
  assert.equal(fixed.json.data.clinicians.find((row) => row.doctorId === doctorId).earned, 300, 'a fixed share is paid only on the two invoiced sessions')

  // Receptionists see neither expenses nor earnings.
  await request('/staff', {
    method: 'POST',
    ...as,
    body: { fullName: 'Front Desk', email: 'desk@finance.clinic', phone: '+201000000304', role: 'receptionist', status: 'active', password: 'password123' },
  })
  const desk = {
    token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@finance.clinic', password: 'password123' } })).json.data.token,
    clinicId,
  }
  assert.equal((await request(`/finance/expenses?from=${march.from}&to=${march.to}`, desk)).status, 403)
  assert.equal((await request(`/finance/earnings?from=${march.from}&to=${march.to}`, desk)).status, 403)
  assert.equal((await request(`/payments/${paid.json.data.id}/refund`, { method: 'POST', ...desk, body: { amount: 10, paidOn: '2027-03-03', reason: 'Try' } })).status, 403)
})

test('two-step verification: setup, sign-in with app and recovery codes, replay and turning it off', async () => {
  const email = 'two-factor@example.com'
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Careful Owner', email, phone: '+201000000400', password: 'password123' },
  })
  const token = register.json.data.token
  assert.equal(register.json.data.user.twoFactorEnabled, false)

  const setup = await request('/auth/two-factor/setup', { method: 'POST', token })
  assert.equal(setup.status, 200)
  const { secret, otpauthUrl } = setup.json.data
  assert.match(otpauthUrl, /^otpauth:\/\/totp\/Eyadix/)
  assert.equal((await request('/auth/two-factor/enable', { method: 'POST', token, body: { code: '000000' } })).status, 400)
  const enabledAt = Date.now()
  const enabled = await request('/auth/two-factor/enable', { method: 'POST', token, body: { code: totpCode(secret, enabledAt) } })
  assert.equal(enabled.status, 200)
  assert.equal(enabled.json.data.recoveryCodes.length, 10)
  assert.equal(enabled.json.data.user.twoFactorEnabled, true)
  const stored = await User.findOne({ email }).select('+twoFactor.secret')
  assert.notEqual(stored.twoFactor.secret, secret)

  // The password alone no longer signs in; the challenge is not a session.
  const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
  assert.equal(login.status, 200)
  assert.equal(login.json.data.twoFactorRequired, true)
  assert.equal(login.json.data.token, undefined)
  const { challengeToken } = login.json.data
  assert.equal((await request('/auth/me', { token: challengeToken })).status, 401)

  const wrong = await request('/auth/login/two-factor', { method: 'POST', body: { challengeToken, code: '123456' } })
  assert.equal(wrong.status, 401)
  // The code used to turn it on can't be used again.
  const replay = await request('/auth/login/two-factor', { method: 'POST', body: { challengeToken, code: totpCode(secret, enabledAt) } })
  assert.equal(replay.status, 401)
  const next = await request('/auth/login/two-factor', {
    method: 'POST',
    body: { challengeToken, code: totpCode(secret, enabledAt + 30_000) },
  })
  assert.equal(next.status, 200)
  assert.ok(next.json.data.token)
  assert.equal((await request('/auth/me', { token: next.json.data.token })).status, 200)

  // A recovery code works once.
  const recovery = enabled.json.data.recoveryCodes[0]
  const withRecovery = await request('/auth/login/two-factor', { method: 'POST', body: { challengeToken, code: recovery } })
  assert.equal(withRecovery.status, 200)
  const recoveryAgain = await request('/auth/login/two-factor', { method: 'POST', body: { challengeToken, code: recovery } })
  assert.equal(recoveryAgain.status, 401)

  // Turning it off needs the password and a code.
  const session = withRecovery.json.data.token
  const badPassword = await request('/auth/two-factor/disable', {
    method: 'POST',
    token: session,
    body: { password: 'wrong-password', code: enabled.json.data.recoveryCodes[1] },
  })
  assert.equal(badPassword.status, 400)
  const off = await request('/auth/two-factor/disable', {
    method: 'POST',
    token: session,
    body: { password: 'password123', code: enabled.json.data.recoveryCodes[1] },
  })
  assert.equal(off.status, 200)
  assert.equal(off.json.data.user.twoFactorEnabled, false)
  const plain = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
  assert.ok(plain.json.data.token)
})

test('patient balance: deposits, paying from balance, refunds back to balance and withdrawals', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Balance Owner', email: 'balance-owner@example.com', phone: '+201000000400', password: 'password123' },
  })
  const token = register.json.data.token
  const clinicId = (await request('/clinics', {
    method: 'POST',
    token,
    body: {
      name: 'Balance Clinic',
      slug: 'balance-clinic',
      type: 'mental-health',
      phone: '+201000000401',
      email: 'balance@clinic.test',
      address: 'Street 40',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id
  const as = { token, clinicId }
  const patientId = (await request('/patients', {
    method: 'POST',
    ...as,
    body: { firstName: 'Salma', lastName: 'Adel', phone: '+201000000402', dateOfBirth: '1995-05-05', gender: 'female' },
  })).json.data.id
  const invoice = (await request('/invoices', {
    method: 'POST',
    ...as,
    body: { patientId, issuedOn: '2027-04-01', dueOn: '2027-04-01', items: [{ description: 'Session', quantity: 1, unitPrice: 600 }] },
  })).json.data
  const balance = async () => (await request(`/payments/balances/${patientId}`, as)).json.data

  assert.equal((await balance()).balance, 0)
  const noFunds = await request('/payments', { method: 'POST', ...as, body: { invoiceId: invoice.id, amount: 100, method: 'balance', paidOn: '2027-04-01' } })
  assert.equal(noFunds.status, 409)

  const deposit = await request(`/payments/balances/${patientId}/deposit`, {
    method: 'POST',
    ...as,
    body: { amount: 1000, method: 'cash', date: '2027-03-30', notes: 'Paid ahead for a package' },
  })
  assert.equal(deposit.status, 201)
  const badMethod = await request(`/payments/balances/${patientId}/deposit`, {
    method: 'POST',
    ...as,
    body: { amount: 10, method: 'balance', date: '2027-03-30' },
  })
  assert.equal(badMethod.status, 400)
  assert.equal((await balance()).balance, 1000)

  const used = await request('/payments', { method: 'POST', ...as, body: { invoiceId: invoice.id, amount: 600, method: 'balance', paidOn: '2027-04-01' } })
  assert.equal(used.status, 201)
  assert.equal((await request(`/invoices/${invoice.id}`, as)).json.data.status, 'paid')
  assert.equal((await balance()).balance, 400)

  // Refunding to the balance puts the money back on account.
  const refund = await request(`/payments/${used.json.data.id}/refund`, {
    method: 'POST',
    ...as,
    body: { amount: 200, paidOn: '2027-04-02', reason: 'Shorter session', method: 'balance' },
  })
  assert.equal(refund.status, 201)
  const after = await balance()
  assert.equal(after.balance, 600)
  assert.deepEqual(after.history.map((item) => item.kind), ['refund', 'use', 'deposit'])
  assert.equal(after.history[1].invoiceNumber, invoice.number)

  const tooMuch = await request(`/payments/balances/${patientId}/withdraw`, {
    method: 'POST',
    ...as,
    body: { amount: 700, method: 'cash', date: '2027-04-03' },
  })
  assert.equal(tooMuch.status, 409)
  const withdrawn = await request(`/payments/balances/${patientId}/withdraw`, {
    method: 'POST',
    ...as,
    body: { amount: 600, method: 'cash', date: '2027-04-03' },
  })
  assert.equal(withdrawn.status, 201)
  assert.equal((await balance()).balance, 0)

  // Removing the refund now would push the balance below zero.
  const removeRefund = await request(`/payments/${refund.json.data.id}`, { method: 'DELETE', ...as })
  assert.equal(removeRefund.status, 409)

  const missing = await request('/payments/balances/000000000000000000000000', as)
  assert.equal(missing.status, 404)
})

test('role permissions: defaults, owner changes, admin limits, reset and audit', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Perm Owner', email: 'perm-owner@example.com', phone: '+201000000500', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: {
      name: 'Perm Clinic',
      slug: 'perm-clinic',
      type: 'mental-health',
      phone: '+201000000501',
      email: 'perm@clinic.test',
      address: 'Street 50',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    const created = await request('/staff', {
      method: 'POST',
      ...owner,
      body: { fullName: `Staff ${role}`, email, phone, role, status: 'active', password: 'password123' },
    })
    assert.equal(created.status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const desk = await addStaff('receptionist', 'desk@perm.test', '+201000000502')
  const admin = await addStaff('admin', 'admin@perm.test', '+201000000503')
  const accountant = await addStaff('accountant', 'acc@perm.test', '+201000000504')

  // The table lists only the roles this clinic type uses, with today's defaults.
  const table = (await request('/clinics/current/permissions', owner)).json.data
  const roles = table.roles.map((item) => item.role)
  assert.ok(roles.includes('psychiatrist') && roles.includes('therapist'))
  assert.ok(!roles.includes('doctor') && !roles.includes('owner'))
  assert.equal((await request('/clinics/current/permissions', desk)).status, 403)
  const current = (await request('/clinics/current', desk)).json.data
  assert.ok(current.myPermissions.includes('billing.edit'))
  assert.ok(!current.myPermissions.includes('billing.refund'))

  // By default the accountant cannot see patients; the owner can allow it.
  assert.equal((await request('/patients', accountant)).status, 403)
  const grant = await request('/clinics/current/permissions/accountant', {
    method: 'PUT',
    ...owner,
    body: { permissions: ['billing.view', 'billing.edit', 'billing.refund', 'finance.view', 'patients.view'] },
  })
  assert.equal(grant.status, 200)
  assert.equal((await request('/patients', accountant)).status, 200)
  assert.equal((await request('/patients', {
    method: 'POST',
    ...accountant,
    body: { firstName: 'No', lastName: 'Edit', phone: '+201000000509', dateOfBirth: '1990-01-01', gender: 'male' },
  })).status, 403)

  // Taking billing away from reception closes invoices; edit permissions pull in view.
  const narrowed = await request('/clinics/current/permissions/receptionist', {
    method: 'PUT',
    ...admin,
    body: { permissions: ['patients.edit', 'appointments.edit'] },
  })
  assert.equal(narrowed.status, 200)
  const deskRow = narrowed.json.data.roles.find((item) => item.role === 'receptionist')
  assert.deepEqual(deskRow.permissions, ['patients.view', 'patients.edit', 'appointments.view', 'appointments.edit'])
  assert.equal(deskRow.custom, true)
  assert.equal((await request('/invoices', desk)).status, 403)
  assert.equal((await request('/patients', desk)).status, 200)
  const dashboard = await request('/reports/dashboard', desk)
  assert.equal(dashboard.status, 200)

  // Admins always have everything, like the owner; unknown roles and keys are refused.
  assert.equal((await request('/clinics/current/permissions/admin', { method: 'PUT', ...admin, body: { permissions: [] } })).status, 400)
  assert.equal((await request('/clinics/current/permissions/admin', { method: 'PUT', ...owner, body: { permissions: ['patients.view'] } })).status, 400)
  assert.equal((await request('/clinics/current/permissions/owner', { method: 'PUT', ...owner, body: { permissions: [] } })).status, 400)
  assert.equal((await request('/clinics/current/permissions/accountant', { method: 'PUT', ...owner, body: { permissions: ['records.view'] } })).status, 400)
  assert.equal((await request('/invoices', admin)).status, 200)
  assert.ok((await request('/clinics/current', admin)).json.data.myPermissions.includes('patients.delete'))
  assert.equal((await request('/staff', admin)).status, 200)

  // Saving the clinic's hours can set every clinician's schedule too.
  const lateHours = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, enabled: day !== 5, start: '10:00', end: '00:00' }))
  const hoursSpecialty = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Hours Psychiatry', department: 'psychiatry' } })).json.data.id
  assert.equal((await request('/doctors', { method: 'POST', ...owner, body: { firstName: 'Hours', lastName: 'Doc', phone: '+201000000508', email: 'hours@perm.test', specialtyIds: [hoursSpecialty] } })).status, 201)
  assert.equal((await request('/clinics/current', { method: 'PATCH', ...owner, body: { workingHours: lateHours, applyHoursToDoctors: true } })).status, 200)
  const hoursDoctor = (await request('/doctors', owner)).json.data.find((item) => item.email === 'hours@perm.test')
  assert.deepEqual(hoursDoctor.workingHours.map(({ day, enabled, start, end }) => ({ day, enabled, start, end })), lateHours)

  // Reset puts a role back to its defaults.
  const reset = await request('/clinics/current/permissions/receptionist', { method: 'PUT', ...owner, body: { permissions: null } })
  assert.equal(reset.status, 200)
  assert.equal(reset.json.data.roles.find((item) => item.role === 'receptionist').custom, false)
  assert.equal((await request('/invoices', desk)).status, 200)

  assert.equal(await AuditLog.countDocuments({ clinicId: owner.clinicId, action: 'permissions.update' }), 3)
})

test('patient file: file numbers, extra details, clinician and search', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'File Owner', email: 'filenumber-owner@example.com', phone: '+201000000600', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: {
      name: 'File Clinic',
      slug: 'filenumber-clinic',
      type: 'mental-health',
      phone: '+201000000601',
      email: 'filenumber@clinic.test',
      address: 'Street 60',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id

  // A patient added before file numbers existed gets number 1 when numbering starts.
  const older = await Patient.create({
    clinicId: owner.clinicId,
    firstName: 'Old',
    lastName: 'Patient',
    phone: '+201000000602',
    phoneDigits: '201000000602',
  })

  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Psychiatry', department: 'psychiatry' } })).json.data.id
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Hala', lastName: 'Said', specialtyId, email: 'hala@file.test', phone: '+201000000603', serviceIds: [] },
  })).json.data.id

  const created = await request('/patients', {
    method: 'POST',
    ...owner,
    body: {
      title: 'mrs',
      firstName: 'Nour',
      lastName: 'Hassan',
      phone: '+201000000604',
      secondPhone: '+201000000605',
      dateOfBirth: '1990-03-03',
      gender: 'female',
      nationality: 'Egyptian',
      maritalStatus: 'married',
      occupation: 'Teacher',
      primaryDoctorId: doctorId,
      tags: ['VIP', ' VIP ', 'Online'],
      insuranceCompany: 'AXA',
      insuranceNumber: 'P-123',
      referralSource: 'physician',
      referralDetails: 'Dr. Karim, neurologist',
    },
  })
  assert.equal(created.status, 201)
  const patient = created.json.data
  assert.equal(patient.fileNumber, 2)
  assert.equal((await Patient.findById(older._id)).fileNumber, 1)
  assert.equal(patient.maritalStatus, 'married')
  assert.equal(patient.primaryDoctorId, doctorId)
  assert.deepEqual(patient.tags, ['VIP', 'Online'])
  assert.equal(patient.referralDetails, 'Dr. Karim, neurologist')

  const next = await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Ali', lastName: 'Fathy', phone: '+201000000606', dateOfBirth: '1985-01-01', gender: 'male' },
  })
  assert.equal(next.json.data.fileNumber, 3)

  const badDoctor = await request(`/patients/${patient.id}`, {
    method: 'PATCH',
    ...owner,
    body: { primaryDoctorId: '000000000000000000000000' },
  })
  assert.equal(badDoctor.status, 400)
  const cleared = await request(`/patients/${patient.id}`, { method: 'PATCH', ...owner, body: { primaryDoctorId: null, occupation: 'Engineer' } })
  assert.equal(cleared.status, 200)
  assert.equal(cleared.json.data.primaryDoctorId, null)
  assert.equal(cleared.json.data.occupation, 'Engineer')
  assert.equal(cleared.json.data.insuranceCompany, 'AXA')

  const found = await request('/patients?search=3', owner)
  assert.ok(found.json.data.some((item) => item.id === next.json.data.id))
})

test('visit flow: check-in, session start and finish, day board, notifications and year summary', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Flow Owner', email: 'flow-owner@example.com', phone: '+201000000700', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: {
      name: 'Flow Clinic',
      slug: 'flow-clinic',
      type: 'mental-health',
      phone: '+201000000701',
      email: 'flow@clinic.test',
      address: 'Street 70',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    const created = await request('/staff', {
      method: 'POST',
      ...owner,
      body: { fullName: `Flow ${role}`, email, phone, role, status: 'active', password: 'password123' },
    })
    assert.equal(created.status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const desk = await addStaff('receptionist', 'desk@flow.test', '+201000000702')
  const therapist = await addStaff('therapist', 'therapist@flow.test', '+201000000703')

  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Therapy', department: 'therapy' } })).json.data.id
  const serviceId = (await request('/services', {
    method: 'POST',
    ...owner,
    body: { specialtyId, name: 'Session', durationMinutes: 50, price: 400 },
  })).json.data.id
  // The clinician profile shares the therapist's email but has never been opened by them.
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Salma', lastName: 'Adel', specialtyId, email: 'therapist@flow.test', phone: '+201000000704', serviceIds: [serviceId] },
  })).json.data.id
  const patientId = (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Karim', lastName: 'Fawzy', phone: '+201000000705', dateOfBirth: '1990-01-01', gender: 'male' },
  })).json.data.id
  const appointment = (await request('/appointments', {
    method: 'POST',
    ...desk,
    body: { patientId, doctorId, specialtyId, serviceId, date: '2027-05-03', startTime: '11:00', status: 'confirmed' },
  })).json.data
  const setStatus = (who, status) => request(`/appointments/${appointment.id}/status`, { method: 'PATCH', ...who, body: { status } })

  // The day board names the patient, clinician and service.
  const board = await request('/appointments/day?date=2027-05-03', desk)
  assert.equal(board.status, 200)
  assert.equal(board.json.data.length, 1)
  assert.equal(board.json.data[0].patientName, 'Karim Fawzy')
  assert.equal(board.json.data[0].doctorName, 'Salma Adel')
  assert.equal(board.json.data[0].serviceName, 'Session')
  assert.equal((await request(`/appointments/day?date=2027-05-03&doctorId=${'0'.repeat(24)}`, desk)).json.data.length, 0)
  assert.equal((await request('/appointments/day?date=bad', desk)).status, 400)

  // The front desk sends a WhatsApp reminder by hand; the board shows it was done.
  const reminded = await request(`/appointments/${appointment.id}/whatsapp-reminded`, { method: 'POST', ...desk })
  assert.equal(reminded.status, 200)
  assert.ok(reminded.json.data.whatsappRemindedAt)
  assert.ok((await request('/appointments/day?date=2027-05-03', desk)).json.data[0].whatsappRemindedAt)

  // Check-in: the clinician is told, the front desk (who did it) is not.
  const arrived = await setStatus(desk, 'arrived')
  assert.equal(arrived.status, 200)
  assert.ok(arrived.json.data.arrivedAt)
  const therapistNotes = (await request('/notifications', therapist)).json.data
  assert.equal(therapistNotes.length, 1)
  assert.equal(therapistNotes[0].type, 'patient-arrived')
  assert.equal(therapistNotes[0].patientName, 'Karim Fawzy')
  assert.equal(therapistNotes[0].read, false)
  assert.equal((await request('/notifications', desk)).json.data.length, 0)

  // Finishing a session is the clinician's call, not the front desk's.
  assert.equal((await setStatus(desk, 'completed')).status, 403)

  // The clinician starts and finishes the session; the front desk is told each time.
  const started = await setStatus(therapist, 'in-session')
  assert.equal(started.status, 200)
  assert.ok(started.json.data.startedAt)

  // Once the patient is in, the front desk cannot undo the check-in, cancel it or mark a no-show.
  assert.equal((await setStatus(desk, 'confirmed')).status, 403)
  assert.equal((await setStatus(desk, 'no-show')).status, 403)
  assert.equal((await request(`/appointments/${appointment.id}/cancel`, { method: 'POST', ...desk, body: { scope: 'one' } })).status, 403)
  assert.equal((await request(`/appointments/${appointment.id}`, { ...desk })).json.data.status, 'in-session')
  const finished = await setStatus(therapist, 'completed')
  assert.ok(finished.json.data.finishedAt)
  const deskNotes = (await request('/notifications', desk)).json.data
  assert.deepEqual(deskNotes.map((item) => item.type), ['session-finished', 'session-started'])
  assert.equal(deskNotes[0].doctorName, 'Salma Adel')
  // The finished-session notice opens the patient's file.
  assert.equal(deskNotes[0].patientId, finished.json.data.patientId)

  // Notices are private to each member and can be marked read.
  const read = await request('/notifications/read', { method: 'POST', ...therapist })
  assert.equal(read.status, 200)
  assert.ok(read.json.data.every((item) => item.read))
  assert.equal((await request('/notifications', desk)).json.data.filter((item) => item.read).length, 0)
  // With a front desk account, the owner is not told about sessions.
  assert.equal((await request('/notifications', owner)).json.data.some((item) => item.type === 'session-finished'), false)

  // Putting a patient in a clinician's care tells that clinician, once, and not the member who did it.
  const second = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Nour', lastName: 'Sami', phone: '+201000000706', dateOfBirth: '1991-01-01', gender: 'female' } })).json.data.id
  assert.equal((await request(`/patients/${second}`, { method: 'PATCH', ...owner, body: { primaryTherapistId: doctorId } })).status, 200)
  assert.equal((await request(`/patients/${second}`, { method: 'PATCH', ...owner, body: { primaryTherapistId: doctorId } })).status, 200)
  const assigned = (await request('/notifications', therapist)).json.data.filter((item) => item.type === 'patient-assigned')
  assert.equal(assigned.length, 1)
  assert.equal(assigned[0].patientName, 'Nour Sami')
  assert.equal(assigned[0].patientId, second)
  assert.ok(assigned[0].byName)
  assert.equal((await request('/notifications', owner)).json.data.some((item) => item.type === 'patient-assigned'), false)

  // A finished visit stays as it is for the front desk; the clinician can reopen it,
  // and going back to booked clears the visit times.
  assert.equal((await setStatus(desk, 'confirmed')).status, 403)
  const reopened = await setStatus(therapist, 'confirmed')
  assert.equal(reopened.json.data.arrivedAt, null)
  assert.equal(reopened.json.data.startedAt, null)
  assert.equal(reopened.json.data.finishedAt, null)

  // A clinic with no active front desk account tells its owner instead.
  const deskMember = (await request('/staff', owner)).json.data.find((item) => item.email === 'desk@flow.test')
  assert.equal((await request(`/staff/${deskMember.id}`, { method: 'PATCH', ...owner, body: { status: 'suspended' } })).status, 200)
  await setStatus(therapist, 'arrived')
  await setStatus(therapist, 'in-session')
  await setStatus(therapist, 'completed')
  const ownerNotes = (await request('/notifications', owner)).json.data
  assert.deepEqual(ownerNotes.slice(0, 2).map((item) => item.type), ['session-finished', 'session-started'])
  assert.equal(ownerNotes[0].patientId, patientId)
  await request(`/staff/${deskMember.id}`, { method: 'PATCH', ...owner, body: { status: 'active' } })
  await setStatus(therapist, 'confirmed')

  // The year summary adds up income and expenses month by month.
  await setStatus(therapist, 'completed')
  const invoice = (await request('/invoices/from-appointment', { method: 'POST', ...owner, body: { appointmentId: appointment.id } })).json.data
  await request('/payments', { method: 'POST', ...owner, body: { invoiceId: invoice.id, amount: 400, method: 'cash', paidOn: '2027-05-03' } })
  await request('/finance/expenses', { method: 'POST', ...owner, body: { category: 'rent', description: 'May rent', amount: 150, paidOn: '2027-05-01' } })
  await request('/finance/expenses', { method: 'POST', ...owner, body: { category: 'supplies', description: 'Paper', amount: 50, paidOn: '2027-06-02' } })
  const year = await request('/finance/yearly?year=2027', owner)
  assert.equal(year.status, 200)
  assert.equal(year.json.data.months.length, 12)
  assert.deepEqual(year.json.data.months[4], { month: '2027-05', income: 400, expenses: 150, net: 250 })
  assert.deepEqual(year.json.data.months[5], { month: '2027-06', income: 0, expenses: 50, net: -50 })
  assert.equal(year.json.data.net, 200)
  assert.equal((await request('/finance/yearly?year=2027', desk)).status, 403)
})

test('moving from another system: patients keep file numbers, notes follow them, exports are logged', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Move Owner', email: 'move-owner@example.com', phone: '+201000000800', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: {
      name: 'Move Clinic',
      slug: 'move-clinic',
      type: 'mental-health',
      phone: '+201000000801',
      email: 'move@clinic.test',
      address: 'Street 80',
      city: 'Cairo',
      country: 'Egypt',
    },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    await request('/staff', { method: 'POST', ...owner, body: { fullName: `Move ${role}`, email, phone, role, status: 'active', password: 'password123' } })
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const psychiatryId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Psychiatry', department: 'psychiatry' } })).json.data.id
  const therapyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Therapy', department: 'therapy' } })).json.data.id
  const hamza = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Mohamed', lastName: 'Hamza', specialtyId: psychiatryId, email: 'hamza@move.test', phone: '+201000000802', serviceIds: [] },
  })).json.data.id
  const aya = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Aya', lastName: 'Samir', specialtyId: therapyId, email: 'aya@move.test', phone: '+201000000803', serviceIds: [] },
  })).json.data.id
  const therapist = await addStaff('therapist', 'aya@move.test', '+201000000804')
  const desk = await addStaff('receptionist', 'desk@move.test', '+201000000805')
  // A therapist runs their sessions but leaves booking new ones to the desk.
  const ayaVisit = { patientId: aya, doctorId: aya, specialtyId: therapyId, serviceId: aya, date: '2030-01-07', startTime: '10:00' }
  assert.equal((await request('/appointments', { method: 'POST', ...therapist, body: ayaVisit })).status, 403)
  assert.equal((await request('/appointments/series', { method: 'POST', ...therapist, body: { ...ayaVisit, repeat: { every: 'week', count: 2 } } })).status, 403)

  // One patient already here holds file number 1.
  await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Old', lastName: 'Patient', phone: '+201000000806', dateOfBirth: '1990-01-01', gender: 'male' } })

  const rows = [
    { line: 2, firstName: 'نجلاء', lastName: 'ابراهيم', fileNumber: '2847', phone: '+2_01204463193', dateOfBirth: '05/07/1994 00:00:00', gender: 'female', doctorName: 'Dr Mohamed Hamza', inactive: 'false' },
    { line: 3, firstName: 'خالد', lastName: 'احمد', fileNumber: '500', phone: '+2 01097369342', gender: 'male', inactive: 'true' },
    { line: 4, firstName: 'سارة', lastName: 'علي', fileNumber: '1', phone: '01000000807' },
    { line: 5, firstName: 'منى', lastName: 'حسن', phone: '01000000808', doctorName: 'Someone Else' },
  ]
  assert.equal((await request('/patients/import', { method: 'POST', ...desk, body: { rows, dryRun: true } })).status, 403)
  const imported = await request('/patients/import', { method: 'POST', ...therapist, body: { rows } })
  assert.equal(imported.status, 201)
  assert.equal(imported.json.data.created, 4)
  const warn = (line) => imported.json.data.rows.find((row) => row.line === line).warnings
  assert.ok(warn(4).includes('fileNumberTaken'))
  assert.ok(warn(5).includes('doctor'))
  const list = (await request('/patients?limit=100', owner)).json.data
  const byPhone = (phone) => list.find((item) => item.phone === phone)
  assert.equal(byPhone('01204463193').fileNumber, 2847)
  assert.equal(byPhone('01204463193').primaryDoctorId, hamza)
  assert.equal(byPhone('01204463193').dateOfBirth, '1994-07-05')
  assert.equal(byPhone('01097369342').status, 'inactive')
  // Patients without a usable number continue after the highest imported one.
  assert.deepEqual([byPhone('01000000807').fileNumber, byPhone('01000000808').fileNumber].sort((a, b) => a - b), [2848, 2849])
  const next = await request('/patients', { method: 'POST', ...owner, body: { firstName: 'New', lastName: 'One', phone: '+201000000809', dateOfBirth: '1990-01-01', gender: 'male' } })
  assert.equal(next.json.data.fileNumber, 2850)

  // Notes follow their patient by file number, or by phone.
  const notes = [
    { line: 2, fileNumber: '#2847', phone: '+2 01204463193', patientName: 'نجلاء ابراهيم', date: '05/11/2025 12:02:49', author: 'Psy Aya', text: 'جلسة أولى\nقلق' },
    { line: 3, fileNumber: '', phone: '+2 01097369342', patientName: 'خالد احمد', date: '03/09/2025 14:00:29', author: 'Dr Mohamed Hamza', text: 'متابعة' },
    { line: 4, fileNumber: '#9999', phone: '', patientName: 'Unknown', date: '01/01/2026 10:00:00', author: 'Psy Aya', text: 'x' },
    { line: 5, fileNumber: '#500', phone: '', patientName: 'خالد', date: '01/01/2026 10:00:00', author: 'Psy Omnia', text: 'y' },
    { line: 6, fileNumber: '#500', phone: '', patientName: 'خالد', date: '01/01/2026 10:00:00', author: 'Psy Aya', text: '' },
  ]
  const check = await request('/medical-records/import', { method: 'POST', ...owner, body: { rows: notes, dryRun: true } })
  assert.equal(check.status, 200)
  assert.deepEqual(check.json.data.rows.map((row) => row.status), ['ready', 'ready', 'no-patient', 'no-author', 'empty'])
  assert.deepEqual(check.json.data.authors.find((item) => item.name === 'Psy Omnia'), { name: 'Psy Omnia', doctorId: null, count: 1 })
  // A clinician imports only onto their own care team: other patients aren't even found or named.
  const mine = await request('/medical-records/import', { method: 'POST', ...therapist, body: { rows: notes, dryRun: true } })
  assert.equal(mine.json.data.rows[1].status, 'no-patient')
  assert.equal(mine.json.data.rows[1].patientName, 'خالد احمد', 'only the name typed in the file is shown')
  assert.equal((await request('/medical-records/import', { method: 'POST', ...desk, body: { rows: notes } })).status, 403)

  // Unknown authors can be pointed to a clinician on screen.
  const run = await request('/medical-records/import', {
    method: 'POST',
    ...owner,
    body: { rows: notes, authors: [{ name: 'Psy Omnia', doctorId: aya }] },
  })
  assert.equal(run.status, 201)
  assert.equal(run.json.data.created, 3)
  const patientId = byPhone('01204463193').id
  const saved = (await request(`/medical-records?patientId=${patientId}`, owner)).json.data
  assert.equal(saved.length, 1)
  assert.equal(saved[0].type, 'therapy-session')
  assert.equal(saved[0].date, '2025-11-05')
  assert.equal(saved[0].status, 'signed')
  assert.equal(saved[0].notes, 'جلسة أولى\nقلق')
  const khaled = (await request(`/medical-records?patientId=${byPhone('01097369342').id}`, owner)).json.data
  assert.ok(khaled.some((item) => item.type === 'psychiatric-follow-up' && item.doctorId === hamza))
  // The imported note puts the therapist on the patient's care team.
  assert.equal((await request(`/medical-records?patientId=${patientId}`, therapist)).json.data.length, 1)

  // Importing the same file again adds nothing.
  const again = await request('/medical-records/import', { method: 'POST', ...owner, body: { rows: notes, authors: [{ name: 'Psy Omnia', doctorId: aya }] } })
  assert.equal(again.json.data.created, 0)
  assert.equal(again.json.data.duplicates, 3)
  assert.equal(await AuditLog.countDocuments({ clinicId: owner.clinicId, action: 'record.import' }), 1)

  // Exports are recorded in the audit log.
  assert.equal((await request('/patients/export-log', { method: 'POST', ...desk, body: { patients: 2 } })).status, 403)
  assert.equal((await request('/patients/export-log', { method: 'POST', ...therapist, body: { patients: 2, records: 5 } })).status, 200)
  assert.equal(await AuditLog.countDocuments({ clinicId: owner.clinicId, action: 'patient.export' }), 1)
})

test('clinicians see only their own patients, and everything on patients they share', async () => {
  const ownerToken = (await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Own Owner', email: 'own-owner@example.com', phone: '+201000000800', password: 'password123' },
  })).json.data.token
  const clinicId = (await request('/clinics', {
    method: 'POST',
    token: ownerToken,
    body: { name: 'Own Clinic', slug: 'own-clinic', type: 'mental-health', phone: '+201000000801', email: 'own@clinic.test', address: 'Street 1', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const owner = { token: ownerToken, clinicId }
  const specialty = async (name, department) => (await request('/specialties', { method: 'POST', ...owner, body: { name, department } })).json.data.id
  const psychiatryId = await specialty('Psychiatry', 'psychiatry')
  const therapyId = await specialty('Therapy', 'therapy')

  async function clinician(fullName, email, role, specialtyId) {
    await request('/staff', { method: 'POST', ...owner, body: { fullName, email, phone: '+201000000802', role, status: 'active', password: 'password123' } })
    const [firstName, lastName] = fullName.split(' ')
    await request('/doctors', { method: 'POST', ...owner, body: { firstName, lastName, specialtyId, email, phone: '+201000000802', serviceIds: [] } })
    const session = { token: (await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })).json.data.token, clinicId }
    return { ...session, doctorId: (await request('/doctors/me', session)).json.data.id }
  }
  const psychiatrist = await clinician('Hany Fouad', 'hany@own.test', 'psychiatrist', psychiatryId)
  const therapist = await clinician('Laila Samy', 'laila@own.test', 'therapist', therapyId)

  const addPatient = async (firstName, phone) => (await request('/patients', {
    method: 'POST', ...owner, body: { firstName, lastName: 'Test', phone, dateOfBirth: '1990-01-01', gender: 'female' },
  })).json.data.id
  const shared = await addPatient('Shared', '+201000000811')
  const psychOnly = await addPatient('Psych', '+201000000812')
  const nobody = await addPatient('Nobody', '+201000000813')

  const service = async (specialtyId) => (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Visit', durationMinutes: 50, price: 300 } })).json.data.id
  const services = { [psychiatryId]: await service(psychiatryId), [therapyId]: await service(therapyId) }
  let ref = 0
  const book = (patientId, who, specialtyId, department) => Appointment.create({
    clinicId, patientId, doctorId: who.doctorId, specialtyId, serviceId: services[specialtyId], department,
    date: '2027-06-01', startTime: '10:00', endTime: '10:50',
    startAt: new Date(`2027-06-01T0${7 + ref}:00:00.000Z`), endAt: new Date(`2027-06-01T0${7 + ref}:50:00.000Z`),
    status: 'confirmed', source: 'reception', bookingReference: `OWN-000${++ref}`,
  })
  await book(shared, psychiatrist, psychiatryId, 'psychiatry')
  await book(psychOnly, psychiatrist, psychiatryId, 'psychiatry')
  await book(shared, therapist, therapyId, 'therapy')

  // Patient list and files: each clinician sees only their own patients; the owner sees everyone.
  const ids = async (who) => (await request('/patients', who)).json.data.map((item) => item.id).sort()
  assert.deepEqual(await ids(therapist), [shared])
  assert.deepEqual(await ids(psychiatrist), [shared, psychOnly].sort())
  assert.equal((await ids(owner)).length, 3)
  assert.equal((await request(`/patients/${psychOnly}`, therapist)).status, 404)
  assert.equal((await request(`/patients/${nobody}`, psychiatrist)).status, 404)
  assert.equal((await request(`/patients/${shared}`, therapist)).status, 200)
  assert.equal((await request(`/patients/${nobody}`, { method: 'PATCH', ...therapist, body: { occupation: 'x' } })).status, 404)

  // A patient the clinician adds themselves is theirs.
  const added = (await request('/patients', {
    method: 'POST', ...therapist, body: { firstName: 'Added', lastName: 'Test', phone: '+201000000814', dateOfBirth: '1990-01-01', gender: 'female' },
  })).json.data.id
  assert.equal((await request(`/patients/${added}`, therapist)).status, 200)

  // The overview counts only the clinician's own patients; the owner sees the whole clinic.
  const total = async (who) => (await request('/reports/dashboard', who)).json.data.totalPatients
  assert.equal(await total(therapist), 2)
  assert.equal(await total(psychiatrist), 2)
  assert.equal(await total(owner), 4)

  // Appointments and the day board: only their own.
  const therapistAppointments = (await request('/appointments', therapist)).json.data
  assert.equal(therapistAppointments.length, 1)
  assert.equal(therapistAppointments[0].doctorId, therapist.doctorId)
  assert.equal((await request(`/appointments?doctorId=${psychiatrist.doctorId}`, therapist)).json.data.length, 0)
  assert.equal((await request('/appointments/day?date=2027-06-01', therapist)).json.data.length, 1)
  assert.equal((await request('/appointments/day?date=2027-06-01', psychiatrist)).json.data.length, 2)
  assert.equal((await request('/appointments/day?date=2027-06-01', owner)).json.data.length, 3)
  const psychVisit = (await request('/appointments', psychiatrist)).json.data[0].id
  assert.equal((await request(`/appointments/${psychVisit}`, therapist)).status, 404)

  // Clinicians who share a patient read each other's notes, diagnosis included.
  const note = await request('/medical-records', {
    method: 'POST', ...psychiatrist,
    body: { patientId: shared, type: 'psychiatric-assessment', date: '2027-06-01', reason: 'Low mood', diagnosis: 'Major depressive disorder' },
  })
  assert.equal(note.status, 201)
  assert.equal((await request(`/medical-records/${note.json.data.id}`, therapist)).status, 200)
  const session = await request('/medical-records', {
    method: 'POST', ...therapist, body: { patientId: shared, type: 'therapy-session', date: '2027-06-01', notes: 'First session' },
  })
  assert.equal(session.status, 201)
  assert.equal(session.json.data.diagnosis, 'Major depressive disorder')
  assert.equal((await request(`/medical-records?patientId=${shared}`, therapist)).json.data.length, 2)
  assert.equal((await request(`/medical-records/${session.json.data.id}`, psychiatrist)).status, 200)
  // A patient who is not theirs stays hidden.
  const other = await request('/medical-records', {
    method: 'POST', ...psychiatrist,
    body: { patientId: psychOnly, type: 'psychiatric-assessment', date: '2027-06-01', reason: 'Review', diagnosis: 'Panic disorder' },
  })
  assert.equal((await request(`/medical-records/${other.json.data.id}`, therapist)).status, 404)
  assert.equal((await request(`/medical-records?patientId=${psychOnly}`, therapist)).json.data.length, 0)
  assert.equal((await request('/medical-records', owner)).json.data.length, 3)
})
