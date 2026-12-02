import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import { createApp } from '../src/app.js'
import { connectDatabase } from '../src/config/database.js'
import { env } from '../src/config/env.js'
import { Appointment } from '../src/modules/appointments/appointment.model.js'
import { Clinic } from '../src/modules/clinics/clinic.model.js'
import { Doctor } from '../src/modules/doctors/doctor.model.js'
import { Membership } from '../src/modules/memberships/membership.model.js'
import { Patient } from '../src/modules/patients/patient.model.js'
import { Prescription } from '../src/modules/prescriptions/prescription.model.js'
import { MedicalRecord } from '../src/modules/medical-records/medical-record.model.js'
import { Service } from '../src/modules/services/service.model.js'
import { Specialty } from '../src/modules/specialties/specialty.model.js'
import { User } from '../src/modules/users/user.model.js'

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
    plan: 'growth',
    monthlyFee: 1200,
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

  const unauthorized = await request('/platform/clinics', {
    method: 'POST',
    body: {
      name: 'Blocked',
      slug: 'blocked-clinic',
      phone: '+966114440003',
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
      date: '2026-11-24',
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
  assert.ok(booking.json.data.reference)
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

  const patient = await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Omar', lastName: 'Faris', phone: '+201222222222', dateOfBirth: '1988-09-03', gender: 'male' },
  })
  const patientId = patient.json.data.id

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

  const note = await request('/medical-records', {
    method: 'POST',
    ...psychiatrist,
    body: {
      patientId,
      doctorId: me.json.data.id,
      type: 'psychiatric-assessment',
      date: '2026-12-01',
      reason: 'Low mood for two months',
      mentalStatus: { mood: 'Low', affect: 'Constricted' },
      risk: { suicide: 'low', notes: 'Passive thoughts, no plan' },
      diagnosis: 'Major depressive disorder',
      diagnosisCode: 'F32.1',
    },
  })
  assert.equal(note.status, 201)
  assert.equal(note.json.data.mentalStatus.mood, 'Low')
  assert.equal(note.json.data.risk.suicide, 'low')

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
