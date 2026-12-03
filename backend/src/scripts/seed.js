import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import { CLINIC_TYPE } from '../constants/clinic-types.js'
import {
  ACCOUNT_STATUS,
  CLINIC_ROLE,
  CLINIC_STATUS,
  DEPARTMENT,
  MEMBERSHIP_STATUS,
} from '../constants/roles.js'
import { Appointment } from '../modules/appointments/appointment.model.js'
import { Clinic } from '../modules/clinics/clinic.model.js'
import { Doctor } from '../modules/doctors/doctor.model.js'
import { Membership } from '../modules/memberships/membership.model.js'
import { scoreMeasure } from '../modules/measures/measure-definitions.js'
import { MeasureRequest, MeasureResponse } from '../modules/measures/measure.model.js'
import { MedicalRecord } from '../modules/medical-records/medical-record.model.js'
import { PatientPackage, SessionPackage } from '../modules/packages/package.model.js'
import { Patient } from '../modules/patients/patient.model.js'
import { Prescription } from '../modules/prescriptions/prescription.model.js'
import { TreatmentPlan } from '../modules/treatment-plans/treatment-plan.model.js'
import { Service } from '../modules/services/service.model.js'
import { Specialty } from '../modules/specialties/specialty.model.js'
import { User } from '../modules/users/user.model.js'
import { defaultWorkingHours } from '../utils/hours.js'
import { hashPassword } from '../utils/password.js'

async function seed() {
  // The seed deletes every collection before writing demo data.
  if (env.isProduction && process.env.ALLOW_SEED !== 'wipe-everything') {
    throw new Error('Refusing to seed: NODE_ENV is production and the seed deletes all data. Use npm run create-admin instead.')
  }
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
    TreatmentPlan.deleteMany({}),
    SessionPackage.deleteMany({}),
    PatientPackage.deleteMany({}),
    MeasureResponse.deleteMany({}),
    MeasureRequest.deleteMany({}),
  ])

  const password = await hashPassword('clinicflow')
  const createUser = (fullName, email, phone) => User.create({
    fullName,
    email,
    phone,
    passwordHash: password,
    accountStatus: ACCOUNT_STATUS.ACTIVE,
  })

  const owner = await createUser('Nora Saleh', 'nora.saleh@sakina.clinic', '+201001001001')
  const psychiatristUser = await createUser('Ahmed Samir', 'ahmed.samir@sakina.clinic', '+201001001002')
  const therapistUser = await createUser('Mariam Adel', 'mariam.adel@sakina.clinic', '+201001001003')
  const receptionistUser = await createUser('Salma Fathy', 'reception@sakina.clinic', '+201001001004')

  const platformAdmin = await User.create({
    fullName: 'Khloud Ayman',
    email: 'khloudayman96@gmail.com',
    phone: '+201000000001',
    passwordHash: await hashPassword('clinicflow'),
    accountStatus: ACCOUNT_STATUS.ACTIVE,
    isPlatformAdmin: true,
  })

  const clinic = await Clinic.create({
    name: 'Sakina Mental Health Center',
    slug: 'sakina',
    type: CLINIC_TYPE.MENTAL_HEALTH,
    description: 'Mental health clinic in Cairo with psychiatry and psychotherapy departments.',
    phone: '+20225552200',
    email: 'hello@sakina.clinic',
    website: 'https://sakina.clinic',
    address: 'Nile Corniche',
    area: 'Maadi',
    city: 'Cairo',
    country: 'Egypt',
    timezone: 'Africa/Cairo',
    status: CLINIC_STATUS.ACTIVE,
    plan: 'growth',
    monthlyFee: 1490,
    subscriptionStatus: 'active',
    workingHours: defaultWorkingHours('12:00', '21:00'),
  })

  const second = await Clinic.create({
    name: 'Hadaa Psychotherapy Center',
    slug: 'hadaa',
    type: CLINIC_TYPE.MENTAL_HEALTH,
    description: 'Psychotherapy and psychiatric follow-up center in Alexandria.',
    phone: '+2034883300',
    email: 'hello@hadaa.clinic',
    website: 'https://hadaa.clinic',
    address: 'Fouad Street',
    area: 'Downtown',
    city: 'Alexandria',
    country: 'Egypt',
    timezone: 'Africa/Cairo',
    status: CLINIC_STATUS.ACTIVE,
    plan: 'starter',
    monthlyFee: 990,
    subscriptionStatus: 'active',
    workingHours: defaultWorkingHours('10:00', '18:00'),
  })

  const member = (user, clinicId, role) => ({
    userId: user._id,
    clinicId,
    role,
    status: MEMBERSHIP_STATUS.ACTIVE,
  })
  await Membership.create([
    member(owner, clinic._id, CLINIC_ROLE.OWNER),
    member(psychiatristUser, clinic._id, CLINIC_ROLE.PSYCHIATRIST),
    member(therapistUser, clinic._id, CLINIC_ROLE.THERAPIST),
    member(receptionistUser, clinic._id, CLINIC_ROLE.RECEPTIONIST),
    member(owner, second._id, CLINIC_ROLE.ADMIN),
  ])

  const [adultPsychiatry, childPsychiatry, individualTherapy, familyTherapy] = await Specialty.create([
    {
      clinicId: clinic._id,
      department: DEPARTMENT.PSYCHIATRY,
      name: 'Adult Psychiatry',
      description: 'Diagnosis and medication management for adults.',
      active: true,
    },
    {
      clinicId: clinic._id,
      department: DEPARTMENT.PSYCHIATRY,
      name: 'Child & Adolescent Psychiatry',
      description: 'Psychiatric care for children and teenagers.',
      active: true,
    },
    {
      clinicId: clinic._id,
      department: DEPARTMENT.THERAPY,
      name: 'Individual Therapy',
      description: 'One-to-one psychotherapy (CBT, DBT, psychodynamic).',
      active: true,
    },
    {
      clinicId: clinic._id,
      department: DEPARTMENT.THERAPY,
      name: 'Family & Couples Therapy',
      description: 'Sessions for couples and families.',
      active: true,
    },
  ])

  const service = (specialty, name, durationMinutes, price) => ({
    clinicId: clinic._id,
    specialtyId: specialty._id,
    department: specialty.department,
    name,
    durationMinutes,
    price,
    active: true,
  })
  const [assessment, followUp, childAssessment, therapySession, familySession] = await Service.create([
    service(adultPsychiatry, 'Psychiatric assessment', 45, 800),
    service(adultPsychiatry, 'Medication follow-up', 20, 400),
    service(childPsychiatry, 'Child psychiatric assessment', 60, 900),
    service(individualTherapy, 'Individual therapy session', 50, 600),
    service(familyTherapy, 'Family therapy session', 60, 900),
  ])

  const [ahmed, , mariam] = await Doctor.create([
    {
      clinicId: clinic._id,
      userId: psychiatristUser._id,
      firstName: 'Ahmed',
      lastName: 'Samir',
      specialtyId: adultPsychiatry._id,
      department: DEPARTMENT.PSYCHIATRY,
      email: psychiatristUser.email,
      phone: psychiatristUser.phone,
      status: 'active',
      yearsExperience: 14,
      bio: 'Consultant psychiatrist focused on mood and anxiety disorders.',
      serviceIds: [assessment._id, followUp._id],
      workingHours: defaultWorkingHours('12:00', '20:00'),
    },
    {
      clinicId: clinic._id,
      firstName: 'Hala',
      lastName: 'Mostafa',
      specialtyId: childPsychiatry._id,
      department: DEPARTMENT.PSYCHIATRY,
      email: 'hala.mostafa@sakina.clinic',
      phone: '+201001001005',
      status: 'active',
      yearsExperience: 9,
      bio: 'Child and adolescent psychiatrist.',
      serviceIds: [childAssessment._id],
      workingHours: defaultWorkingHours('14:00', '20:00'),
    },
    {
      clinicId: clinic._id,
      userId: therapistUser._id,
      firstName: 'Mariam',
      lastName: 'Adel',
      specialtyId: individualTherapy._id,
      department: DEPARTMENT.THERAPY,
      email: therapistUser.email,
      phone: therapistUser.phone,
      status: 'active',
      yearsExperience: 7,
      bio: 'Clinical psychologist offering CBT for anxiety and depression.',
      serviceIds: [therapySession._id],
      workingHours: defaultWorkingHours('12:00', '21:00'),
    },
    {
      clinicId: clinic._id,
      firstName: 'Youssef',
      lastName: 'Kamal',
      specialtyId: familyTherapy._id,
      department: DEPARTMENT.THERAPY,
      email: 'youssef.kamal@sakina.clinic',
      phone: '+201001001006',
      status: 'active',
      yearsExperience: 11,
      bio: 'Family and couples therapist.',
      serviceIds: [familySession._id],
      workingHours: defaultWorkingHours('15:00', '21:00'),
    },
  ])

  const [amina] = await Patient.create([
    {
      clinicId: clinic._id,
      firstName: 'Amina',
      lastName: 'Hassan',
      email: 'amina@example.com',
      phone: '+201111111111',
      phoneDigits: '201111111111',
      dateOfBirth: '1992-04-12',
      gender: 'female',
      status: 'active',
      notes: '',
      address: '14 Road 233, Degla, Maadi, Cairo',
      emergencyContact: { name: 'Hoda Hassan', relationship: 'Sister', phone: '+201155555555' },
      referralSource: 'physician',
      consents: [
        { type: 'treatment', givenOn: '2026-11-20', recordedBy: receptionistUser._id, recordedByName: 'Salma Fathy' },
        { type: 'privacy', givenOn: '2026-11-20', recordedBy: receptionistUser._id, recordedByName: 'Salma Fathy' },
      ],
    },
    {
      clinicId: clinic._id,
      firstName: 'Omar',
      lastName: 'Faris',
      email: 'omar@example.com',
      phone: '+201222222222',
      phoneDigits: '201222222222',
      dateOfBirth: '1988-09-03',
      gender: 'male',
      status: 'active',
      notes: '',
    },
  ])

  const assessmentNote = await MedicalRecord.create({
    clinicId: clinic._id,
    patientId: amina._id,
    doctorId: ahmed._id,
    type: 'psychiatric-assessment',
    date: '2026-11-20',
    reason: 'Low mood, poor sleep and loss of interest for two months.',
    historyOfPresentIllness: 'Symptoms started after a job loss. No previous psychiatric treatment.',
    mentalStatus: {
      appearance: 'Well kempt',
      behavior: 'Cooperative, good eye contact',
      speech: 'Normal rate, low volume',
      mood: '"Sad most of the time"',
      affect: 'Constricted, congruent',
      thoughtProcess: 'Goal directed',
      thoughtContent: 'Hopelessness, no delusions',
      perception: 'No hallucinations',
      cognition: 'Oriented, intact',
      insight: 'Good',
      judgment: 'Good',
    },
    risk: { suicide: 'low', selfHarm: 'none', harmToOthers: 'none', notes: 'Passive death wishes, no plan or intent. Safety plan discussed.' },
    diagnosis: 'Major depressive disorder, single episode, moderate',
    diagnosisCode: 'F32.1',
    notes: 'Referred to the therapy department for CBT.',
    treatment: 'Start sertraline. Review in 4 weeks.',
    authorUserId: psychiatristUser._id,
    status: 'signed',
    signedAt: new Date('2026-11-20T13:30:00.000Z'),
    signedByUserId: psychiatristUser._id,
  })

  await Prescription.create({
    clinicId: clinic._id,
    patientId: amina._id,
    doctorId: ahmed._id,
    recordId: assessmentNote._id,
    reference: 'RX-SEED0001',
    date: '2026-11-20',
    items: [
      {
        drugName: 'Sertraline',
        strength: '50 mg',
        form: 'Tablet',
        dose: '1 tablet',
        frequency: 'Once daily after breakfast',
        duration: '4 weeks',
        instructions: 'Start with half a tablet for the first week.',
      },
    ],
    notes: 'Contact the clinic if side effects appear.',
    createdBy: psychiatristUser._id,
  })

  const cbtPackage = await SessionPackage.create({
    clinicId: clinic._id,
    department: DEPARTMENT.THERAPY,
    name: 'CBT package — 8 sessions',
    description: 'Eight weekly individual CBT sessions.',
    sessionCount: 8,
    price: 4000,
    validityDays: 120,
    active: true,
  })

  // The newest risk assessment (the 27 Nov therapy session) sets the flag.
  amina.riskFlag = {
    level: 'low',
    note: 'No plan or intent. Safety plan remains in place.',
    source: 'note',
    sourceDate: '2026-11-27',
    updatedAt: new Date('2026-11-27T12:00:00.000Z'),
    updatedByName: 'Mariam Adel',
  }
  await amina.save()

  const aminaPackage = await PatientPackage.create({
    clinicId: clinic._id,
    packageId: cbtPackage._id,
    patientId: amina._id,
    purchasedOn: '2026-11-27',
    expiresOn: '2027-03-27',
    sessionsTotal: 8,
    sessionsUsed: 1,
    status: 'active',
  })

  await MedicalRecord.create({
    clinicId: clinic._id,
    patientId: amina._id,
    doctorId: mariam._id,
    type: 'therapy-session',
    date: '2026-11-27',
    reason: 'First CBT session after the psychiatry referral.',
    session: {
      modality: 'CBT',
      interventions: 'Introduced activity scheduling and a thought record.',
      response: 'Engaged and completed the in-session example.',
      homework: 'One thought record each day.',
    },
    risk: { suicide: 'low', selfHarm: 'none', harmToOthers: 'none', notes: 'No plan or intent. Safety plan remains in place.' },
    patientPackageId: aminaPackage._id,
    diagnosis: 'Major depressive disorder, single episode, moderate',
    diagnosisCode: 'F32.1',
    notes: 'Session 1 of weekly CBT.',
    treatment: 'Continue weekly CBT and review the plan after eight sessions.',
    privateNotes: 'Felt rushed at the end; leave more time for homework review next week.',
    authorUserId: therapistUser._id,
  })

  await TreatmentPlan.create({
    clinicId: clinic._id,
    patientId: amina._id,
    doctorId: mariam._id,
    focus: 'Moderate depressive episode. Medication stays with psychiatry; therapy is weekly CBT.',
    goals: ['Return to a regular sleep pattern', 'Resume job applications', 'Reduce low mood through the week'],
    interventions: 'Weekly individual CBT: activity scheduling, thought records, and behavioral experiments.',
    frequency: 'Weekly',
    startDate: '2026-11-27',
    reviewDate: '2027-01-22',
    status: 'active',
    notes: 'Coordinate with psychiatry if mood drops or risk changes.',
  })

  // PHQ-9 and GAD-7 over the first weeks of care, easing as treatment starts.
  const measure = (name, takenOn, answers, by, source = 'clinician') => ({
    clinicId: clinic._id,
    patientId: amina._id,
    measure: name,
    answers,
    ...scoreMeasure(name, answers),
    takenOn,
    source,
    recordedByUserId: by?._id ?? null,
    recordedByName: by?.fullName ?? '',
  })
  await MeasureResponse.create([
    measure('phq9', '2026-11-20', [2, 2, 3, 2, 1, 2, 2, 1, 1], psychiatristUser),
    measure('gad7', '2026-11-20', [2, 2, 2, 1, 1, 2, 2], psychiatristUser),
    measure('phq9', '2026-11-27', [2, 2, 2, 2, 1, 2, 1, 1, 0], therapistUser),
    measure('gad7', '2026-11-27', [2, 1, 2, 1, 1, 2, 1], therapistUser),
    measure('phq9', '2026-12-01', [1, 2, 2, 1, 1, 1, 1, 1, 0], null, 'patient'),
    measure('gad7', '2026-12-01', [1, 1, 2, 1, 1, 1, 1], null, 'patient'),
  ])

  const secondTherapy = await Specialty.create({
    clinicId: second._id,
    department: DEPARTMENT.THERAPY,
    name: 'Individual Therapy',
    description: 'One-to-one psychotherapy.',
    active: true,
  })

  const secondSession = await Service.create({
    clinicId: second._id,
    specialtyId: secondTherapy._id,
    department: DEPARTMENT.THERAPY,
    name: 'Therapy session',
    durationMinutes: 50,
    price: 500,
    active: true,
  })

  await Doctor.create({
    clinicId: second._id,
    firstName: 'Rania',
    lastName: 'Mahmoud',
    specialtyId: secondTherapy._id,
    department: DEPARTMENT.THERAPY,
    email: 'rania@hadaa.clinic',
    phone: '+201001002001',
    status: 'active',
    yearsExperience: 10,
    bio: 'Psychotherapist for anxiety, grief and life transitions.',
    serviceIds: [secondSession._id],
    workingHours: defaultWorkingHours('10:00', '18:00'),
  })

  console.log('Seed complete')
  console.log('Clinic owner:', owner.email, '/ clinicflow')
  console.log('Psychiatrist:', psychiatristUser.email, '/ clinicflow')
  console.log('Therapist:', therapistUser.email, '/ clinicflow')
  console.log('Receptionist:', receptionistUser.email, '/ clinicflow')
  console.log('Platform admin:', platformAdmin.email, '/ clinicflow')
  console.log('Clinics:', clinic.slug, second.slug)
  await mongoose.disconnect()
}

seed().catch(async (error) => {
  console.error(error)
  await mongoose.disconnect()
  process.exit(1)
})
