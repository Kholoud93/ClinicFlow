import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import {
  ACCOUNT_STATUS,
  CLINIC_ROLE,
  CLINIC_STATUS,
  MEMBERSHIP_STATUS,
} from '../constants/roles.js'
import { Appointment } from '../modules/appointments/appointment.model.js'
import { Clinic } from '../modules/clinics/clinic.model.js'
import { Doctor } from '../modules/doctors/doctor.model.js'
import { Membership } from '../modules/memberships/membership.model.js'
import { Patient } from '../modules/patients/patient.model.js'
import { Service } from '../modules/services/service.model.js'
import { Specialty } from '../modules/specialties/specialty.model.js'
import { User } from '../modules/users/user.model.js'
import { defaultWorkingHours } from '../utils/hours.js'
import { hashPassword } from '../utils/password.js'

async function seed() {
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
  ])

  const owner = await User.create({
    fullName: 'Nora Saleh',
    email: 'nora.saleh@alnoor.clinic',
    phone: '+966551001001',
    passwordHash: await hashPassword('clinicflow'),
    accountStatus: ACCOUNT_STATUS.ACTIVE,
  })

  const platformAdmin = await User.create({
    fullName: 'Khloud Ayman',
    email: 'khloudayman96@gmail.com',
    phone: '+201000000001',
    passwordHash: await hashPassword('clinicflow'),
    accountStatus: ACCOUNT_STATUS.ACTIVE,
    isPlatformAdmin: true,
  })

  const clinic = await Clinic.create({
    name: 'Al Noor Medical Center',
    slug: 'al-noor',
    description: 'Multi-specialty clinic in Cairo for everyday care and specialist visits.',
    phone: '+20225552200',
    email: 'hello@alnoor.clinic',
    website: 'https://alnoor.clinic',
    address: 'Nile Corniche',
    area: 'Maadi',
    city: 'Cairo',
    country: 'Egypt',
    timezone: 'Africa/Cairo',
    status: CLINIC_STATUS.ACTIVE,
    plan: 'growth',
    monthlyFee: 1490,
    subscriptionStatus: 'active',
    workingHours: defaultWorkingHours(),
  })

  const smile = await Clinic.create({
    name: 'Smile Clinic',
    slug: 'smile-clinic',
    description: 'Modern dental clinic in Cairo for cleaning, whitening, and orthodontics.',
    phone: '+20224883300',
    email: 'hello@smile.clinic',
    website: 'https://smile.clinic',
    address: 'Tahrir Street',
    area: 'Downtown',
    city: 'Cairo',
    country: 'Egypt',
    timezone: 'Africa/Cairo',
    status: CLINIC_STATUS.ACTIVE,
    plan: 'growth',
    monthlyFee: 990,
    subscriptionStatus: 'active',
    workingHours: defaultWorkingHours('10:00', '18:00'),
  })

  await Membership.create([
    {
      userId: owner._id,
      clinicId: clinic._id,
      role: CLINIC_ROLE.OWNER,
      status: MEMBERSHIP_STATUS.ACTIVE,
    },
    {
      userId: owner._id,
      clinicId: smile._id,
      role: CLINIC_ROLE.ADMIN,
      status: MEMBERSHIP_STATUS.ACTIVE,
    },
  ])

  const cardio = await Specialty.create({
    clinicId: clinic._id,
    name: 'Cardiology',
    description: 'Heart and blood pressure visits.',
    active: true,
  })

  const consult = await Service.create({
    clinicId: clinic._id,
    specialtyId: cardio._id,
    name: 'Consultation',
    durationMinutes: 30,
    price: 150,
    active: true,
  })

  await Doctor.create({
    clinicId: clinic._id,
    firstName: 'Noura',
    lastName: 'Al-Harbi',
    specialtyId: cardio._id,
    email: 'noura.alharbi@alnoor.clinic',
    phone: '+966554102201',
    status: 'active',
    yearsExperience: 12,
    bio: 'Consultant cardiologist focused on prevention and follow-up.',
    serviceIds: [consult._id],
    workingHours: defaultWorkingHours(),
  })

  await Patient.create([
    {
      clinicId: clinic._id,
      firstName: 'Amina',
      lastName: 'Hassan',
      email: 'amina@example.com',
      phone: '+966551111111',
      phoneDigits: '966551111111',
      dateOfBirth: '1992-04-12',
      gender: 'female',
      status: 'active',
      notes: '',
    },
    {
      clinicId: clinic._id,
      firstName: 'Omar',
      lastName: 'Faris',
      email: 'omar@example.com',
      phone: '+966552222222',
      phoneDigits: '966552222222',
      dateOfBirth: '1988-09-03',
      gender: 'male',
      status: 'active',
      notes: '',
    },
  ])

  const dentistry = await Specialty.create({
    clinicId: smile._id,
    name: 'Dentistry',
    description: 'Dental checks and hygiene visits.',
    active: true,
  })

  const cleaning = await Service.create({
    clinicId: smile._id,
    specialtyId: dentistry._id,
    name: 'Dental cleaning',
    durationMinutes: 45,
    price: 250,
    active: true,
  })

  await Doctor.create({
    clinicId: smile._id,
    firstName: 'Rania',
    lastName: 'Al-Mutairi',
    specialtyId: dentistry._id,
    email: 'rania@smile.clinic',
    phone: '+966557001101',
    status: 'active',
    yearsExperience: 10,
    bio: 'General dentist focused on hygiene and whitening visits.',
    serviceIds: [cleaning._id],
    workingHours: defaultWorkingHours('10:00', '18:00'),
  })

  console.log('Seed complete')
  console.log('Clinic owner:', owner.email, '/ clinicflow')
  console.log('Platform admin:', platformAdmin.email, '/ clinicflow')
  console.log('Clinics:', clinic.slug, smile.slug)
  await mongoose.disconnect()
}

seed().catch(async (error) => {
  console.error(error)
  await mongoose.disconnect()
  process.exit(1)
})
