import type { Activity, AppNotification } from '../types/common.types.ts'
import type { Appointment } from '../types/appointment.types.ts'
import type { Invoice, InvoiceItem, Payment } from '../types/billing.types.ts'
import type { Specialty, ClinicService } from '../types/catalog.types.ts'
import type { Clinic } from '../types/clinic.types.ts'
import type { Weekday, WorkingHours, Doctor } from '../types/doctor.types.ts'
import type { Patient } from '../types/patient.types.ts'
import type { MedicalRecord } from '../types/record.types.ts'
import type { StaffMember } from '../types/staff.types.ts'

export const demoClinicId = 'c-alnoor'

function hours(start = '09:00', end = '17:00', closed: Weekday[] = [5, 6]): WorkingHours[] {
  return ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((day) => ({
    day,
    enabled: !closed.includes(day),
    start,
    end,
  }))
}

function line(descriptionKey: string, quantity: number, unitPrice: number): InvoiceItem {
  return { descriptionKey, description: '', quantity, unitPrice }
}

const clinics: Clinic[] = [
  {
    id: demoClinicId,
    slug: 'al-noor',
    name: 'Al Noor Medical Center',
    city: 'Riyadh',
    country: 'Saudi Arabia',
    phone: '+966 11 455 2200',
    email: 'hello@alnoor.clinic',
    address: 'Olaya Street, Riyadh',
    status: 'active',
    plan: 'growth',
    monthlyFee: 999,
    renewalDate: '2026-12-01',
    createdAt: '2024-02-11',
    descriptionKey: 'content.clinics.alnoor',
    description: '',
    timezone: 'Asia/Riyadh',
    workingHours: hours(),
  },
  {
    id: 'c-hayat',
    slug: 'hayat-clinic',
    name: 'Hayat Family Clinic',
    city: 'Jeddah',
    country: 'Saudi Arabia',
    phone: '+966 12 660 1180',
    email: 'care@hayat.clinic',
    address: 'Al Hamra, Jeddah',
    status: 'trial',
    plan: 'starter',
    monthlyFee: 499,
    renewalDate: '2026-12-15',
    createdAt: '2026-10-02',
    descriptionKey: 'content.clinics.hayat',
    description: '',
    timezone: 'Asia/Riyadh',
    workingHours: hours(),
  },
  {
    id: 'c-nile',
    slug: 'nile-care',
    name: 'Nile Care Polyclinic',
    city: 'Cairo',
    country: 'Egypt',
    phone: '+20 2 2735 4400',
    email: 'info@nilecare.clinic',
    address: 'Zamalek, Cairo',
    status: 'suspended',
    plan: 'growth',
    monthlyFee: 999,
    renewalDate: '2026-09-01',
    createdAt: '2025-04-19',
    descriptionKey: 'content.clinics.nile',
    description: '',
    timezone: 'Africa/Cairo',
    workingHours: hours(),
  },
  {
    id: 'c-oasis',
    slug: 'oasis-dental',
    name: 'Oasis Dental',
    city: 'Dammam',
    country: 'Saudi Arabia',
    phone: '+966 13 802 7740',
    email: 'smile@oasis.dental',
    address: 'King Fahd Road, Dammam',
    status: 'active',
    plan: 'starter',
    monthlyFee: 499,
    renewalDate: '2027-01-08',
    createdAt: '2025-08-23',
    descriptionKey: 'content.clinics.oasis',
    description: '',
    timezone: 'Asia/Riyadh',
    workingHours: hours(),
  },
  {
    id: 'c-smile',
    slug: 'smile-clinic',
    name: 'Smile Clinic',
    city: 'Riyadh',
    country: 'Saudi Arabia',
    phone: '+966 11 488 3300',
    email: 'hello@smile.clinic',
    address: 'Tahlia Street, Riyadh',
    status: 'active',
    plan: 'growth',
    monthlyFee: 999,
    renewalDate: '2027-02-01',
    createdAt: '2025-01-14',
    descriptionKey: 'content.clinics.smile',
    description: '',
    timezone: 'Asia/Riyadh',
    workingHours: hours('10:00', '18:00'),
  },
  {
    id: 'c-hope',
    slug: 'hope-clinic',
    name: 'Hope Clinic',
    city: 'Jeddah',
    country: 'Saudi Arabia',
    phone: '+966 12 650 7788',
    email: 'care@hope.clinic',
    address: 'Corniche Road, Jeddah',
    status: 'active',
    plan: 'starter',
    monthlyFee: 499,
    renewalDate: '2026-12-20',
    createdAt: '2025-06-08',
    descriptionKey: 'content.clinics.hope',
    description: '',
    timezone: 'Asia/Riyadh',
    workingHours: hours('08:00', '16:00'),
  },
]

const specialties: Specialty[] = [
  { id: 'sp-card', clinicId: demoClinicId, nameKey: 'content.specialties.cardiology.name', name: '', descriptionKey: 'content.specialties.cardiology.description', description: '', active: true },
  { id: 'sp-derm', clinicId: demoClinicId, nameKey: 'content.specialties.dermatology.name', name: '', descriptionKey: 'content.specialties.dermatology.description', description: '', active: true },
  { id: 'sp-pedia', clinicId: demoClinicId, nameKey: 'content.specialties.pediatrics.name', name: '', descriptionKey: 'content.specialties.pediatrics.description', description: '', active: true },
  { id: 'sp-dent', clinicId: demoClinicId, nameKey: 'content.specialties.dentistry.name', name: '', descriptionKey: 'content.specialties.dentistry.description', description: '', active: true },
  { id: 'sp-family', clinicId: demoClinicId, nameKey: 'content.specialties.family.name', name: '', descriptionKey: 'content.specialties.family.description', description: '', active: true },
  { id: 'sp-hayat-family', clinicId: 'c-hayat', nameKey: 'content.specialties.family.name', name: '', descriptionKey: 'content.specialties.family.description', description: '', active: true },
  { id: 'sp-hayat-pedia', clinicId: 'c-hayat', nameKey: 'content.specialties.pediatrics.name', name: '', descriptionKey: 'content.specialties.pediatrics.description', description: '', active: true },
  { id: 'sp-oasis-dent', clinicId: 'c-oasis', nameKey: 'content.specialties.dentistry.name', name: '', descriptionKey: 'content.specialties.dentistry.description', description: '', active: true },
  { id: 'sp-nile-card', clinicId: 'c-nile', nameKey: 'content.specialties.general.name', name: '', descriptionKey: 'content.specialties.general.description', description: '', active: false },
  { id: 'sp-smile-dent', clinicId: 'c-smile', nameKey: 'content.specialties.dentistry.name', name: '', descriptionKey: 'content.specialties.dentistry.description', description: '', active: true },
  { id: 'sp-smile-ortho', clinicId: 'c-smile', nameKey: 'content.specialties.orthodontics.name', name: '', descriptionKey: 'content.specialties.orthodontics.description', description: '', active: true },
  { id: 'sp-hope-family', clinicId: 'c-hope', nameKey: 'content.specialties.family.name', name: '', descriptionKey: 'content.specialties.family.description', description: '', active: true },
  { id: 'sp-hope-pedia', clinicId: 'c-hope', nameKey: 'content.specialties.pediatrics.name', name: '', descriptionKey: 'content.specialties.pediatrics.description', description: '', active: true },
  { id: 'sp-hope-women', clinicId: 'c-hope', nameKey: 'content.specialties.womens.name', name: '', descriptionKey: 'content.specialties.womens.description', description: '', active: true },
]

const services: ClinicService[] = [
  { id: 'sv-consult', clinicId: demoClinicId, specialtyId: 'sp-family', nameKey: 'content.services.consult', name: '', durationMinutes: 30, price: 150, active: true },
  { id: 'sv-follow', clinicId: demoClinicId, specialtyId: 'sp-family', nameKey: 'content.services.followUp', name: '', durationMinutes: 20, price: 100, active: true },
  { id: 'sv-skin', clinicId: demoClinicId, specialtyId: 'sp-derm', nameKey: 'content.services.skinExam', name: '', durationMinutes: 30, price: 180, active: true },
  { id: 'sv-child', clinicId: demoClinicId, specialtyId: 'sp-pedia', nameKey: 'content.services.childCheck', name: '', durationMinutes: 30, price: 140, active: true },
  { id: 'sv-clean', clinicId: demoClinicId, specialtyId: 'sp-dent', nameKey: 'content.services.cleaning', name: '', durationMinutes: 45, price: 220, active: true },
  { id: 'sv-ecg', clinicId: demoClinicId, specialtyId: 'sp-card', nameKey: 'content.services.ecg', name: '', durationMinutes: 20, price: 200, active: true },
  { id: 'sv-hayat-consult', clinicId: 'c-hayat', specialtyId: 'sp-hayat-family', nameKey: 'content.services.consult', name: '', durationMinutes: 30, price: 150, active: true },
  { id: 'sv-oasis-clean', clinicId: 'c-oasis', specialtyId: 'sp-oasis-dent', nameKey: 'content.services.cleaning', name: '', durationMinutes: 45, price: 220, active: true },
  { id: 'sv-nile-consult', clinicId: 'c-nile', specialtyId: 'sp-nile-card', nameKey: 'content.services.consult', name: '', durationMinutes: 30, price: 180, active: false },
  { id: 'sv-smile-clean', clinicId: 'c-smile', specialtyId: 'sp-smile-dent', nameKey: 'content.services.cleaning', name: '', durationMinutes: 45, price: 250, active: true },
  { id: 'sv-smile-whitening', clinicId: 'c-smile', specialtyId: 'sp-smile-dent', nameKey: 'content.services.whitening', name: '', durationMinutes: 60, price: 480, active: true },
  { id: 'sv-smile-braces', clinicId: 'c-smile', specialtyId: 'sp-smile-ortho', nameKey: 'content.services.bracesConsult', name: '', durationMinutes: 40, price: 300, active: true },
  { id: 'sv-hope-consult', clinicId: 'c-hope', specialtyId: 'sp-hope-family', nameKey: 'content.services.consult', name: '', durationMinutes: 30, price: 160, active: true },
  { id: 'sv-hope-child', clinicId: 'c-hope', specialtyId: 'sp-hope-pedia', nameKey: 'content.services.childCheck', name: '', durationMinutes: 30, price: 150, active: true },
  { id: 'sv-hope-women', clinicId: 'c-hope', specialtyId: 'sp-hope-women', nameKey: 'content.services.womensVisit', name: '', durationMinutes: 30, price: 190, active: true },
]

const doctors: Doctor[] = [
  { id: 'd-noura', clinicId: demoClinicId, firstName: 'Noura', lastName: 'Al-Harbi', specialtyId: 'sp-card', email: 'noura.alharbi@alnoor.clinic', phone: '+966 55 410 2201', status: 'active', yearsExperience: 12, bioKey: 'content.doctors.noura', bio: '', serviceIds: ['sv-consult', 'sv-ecg', 'sv-follow'], workingHours: hours() },
  { id: 'd-samir', clinicId: demoClinicId, firstName: 'Samir', lastName: 'Fadel', specialtyId: 'sp-derm', email: 'samir.fadel@alnoor.clinic', phone: '+966 55 410 2202', status: 'active', yearsExperience: 9, bioKey: 'content.doctors.samir', bio: '', serviceIds: ['sv-consult', 'sv-skin'], workingHours: hours() },
  { id: 'd-lina', clinicId: demoClinicId, firstName: 'Lina', lastName: 'Haddad', specialtyId: 'sp-pedia', email: 'lina.haddad@alnoor.clinic', phone: '+966 55 410 2203', status: 'active', yearsExperience: 8, bioKey: 'content.doctors.lina', bio: '', serviceIds: ['sv-consult', 'sv-child'], workingHours: hours() },
  { id: 'd-karim', clinicId: demoClinicId, firstName: 'Karim', lastName: 'Yousef', specialtyId: 'sp-family', email: 'karim.yousef@alnoor.clinic', phone: '+966 55 410 2204', status: 'on-leave', yearsExperience: 15, bioKey: 'content.doctors.karim', bio: '', serviceIds: ['sv-consult', 'sv-follow'], workingHours: hours() },
  { id: 'd-hana', clinicId: 'c-hayat', firstName: 'Hana', lastName: 'Omar', specialtyId: 'sp-hayat-family', email: 'hana.omar@hayat.clinic', phone: '+966 56 220 1188', status: 'active', yearsExperience: 7, bioKey: 'content.doctors.hana', bio: '', serviceIds: ['sv-hayat-consult'], workingHours: hours() },
  { id: 'd-faisal', clinicId: 'c-oasis', firstName: 'Faisal', lastName: 'Darwish', specialtyId: 'sp-oasis-dent', email: 'faisal.darwish@oasis.dental', phone: '+966 50 773 4412', status: 'active', yearsExperience: 11, bioKey: 'content.doctors.faisal', bio: '', serviceIds: ['sv-oasis-clean'], workingHours: hours() },
  { id: 'd-rania', clinicId: 'c-smile', firstName: 'Rania', lastName: 'Al-Mutairi', specialtyId: 'sp-smile-dent', email: 'rania@smile.clinic', phone: '+966 55 700 1101', status: 'active', yearsExperience: 10, bioKey: 'content.doctors.rania', bio: '', serviceIds: ['sv-smile-clean', 'sv-smile-whitening'], workingHours: hours('10:00', '18:00') },
  { id: 'd-yazid', clinicId: 'c-smile', firstName: 'Yazid', lastName: 'Farouq', specialtyId: 'sp-smile-ortho', email: 'yazid@smile.clinic', phone: '+966 55 700 1102', status: 'active', yearsExperience: 14, bioKey: 'content.doctors.yazid', bio: '', serviceIds: ['sv-smile-braces'], workingHours: hours('10:00', '18:00') },
  { id: 'd-salma', clinicId: 'c-smile', firstName: 'Salma', lastName: 'Nader', specialtyId: 'sp-smile-dent', email: 'salma@smile.clinic', phone: '+966 55 700 1103', status: 'active', yearsExperience: 6, bioKey: 'content.doctors.salma', bio: '', serviceIds: ['sv-smile-clean'], workingHours: hours('10:00', '18:00') },
  { id: 'd-jad', clinicId: 'c-hope', firstName: 'Jad', lastName: 'Mansour', specialtyId: 'sp-hope-family', email: 'jad@hope.clinic', phone: '+966 56 880 2201', status: 'active', yearsExperience: 13, bioKey: 'content.doctors.jad', bio: '', serviceIds: ['sv-hope-consult'], workingHours: hours('08:00', '16:00') },
  { id: 'd-maya', clinicId: 'c-hope', firstName: 'Maya', lastName: 'Khalil', specialtyId: 'sp-hope-pedia', email: 'maya@hope.clinic', phone: '+966 56 880 2202', status: 'active', yearsExperience: 9, bioKey: 'content.doctors.maya', bio: '', serviceIds: ['sv-hope-child'], workingHours: hours('08:00', '16:00') },
  { id: 'd-leila', clinicId: 'c-hope', firstName: 'Leila', lastName: 'Hassan', specialtyId: 'sp-hope-women', email: 'leila@hope.clinic', phone: '+966 56 880 2203', status: 'active', yearsExperience: 11, bioKey: 'content.doctors.leila', bio: '', serviceIds: ['sv-hope-women'], workingHours: hours('08:00', '16:00') },
]

const patients: Patient[] = [
  { id: 'p-amina', clinicId: demoClinicId, firstName: 'Amina', lastName: 'Hassan', email: 'amina.hassan@email.com', phone: '+966 55 123 4567', dateOfBirth: '1992-04-12', gender: 'female', status: 'active', notesKey: 'content.notes.amina', notes: '', createdAt: '2024-03-12' },
  { id: 'p-omar', clinicId: demoClinicId, firstName: 'Omar', lastName: 'Nasser', email: 'omar.nasser@email.com', phone: '+966 55 987 6543', dateOfBirth: '1984-11-03', gender: 'male', status: 'active', notesKey: 'content.notes.omar', notes: '', createdAt: '2025-01-20' },
  { id: 'p-layla', clinicId: demoClinicId, firstName: 'Layla', lastName: 'Karim', email: 'layla.karim@email.com', phone: '+966 55 246 8135', dateOfBirth: '2018-07-21', gender: 'female', status: 'active', notesKey: 'content.notes.layla', notes: '', createdAt: '2025-06-02' },
  { id: 'p-youssef', clinicId: demoClinicId, firstName: 'Youssef', lastName: 'Farid', email: 'youssef.farid@email.com', phone: '+966 55 369 2581', dateOfBirth: '1978-01-30', gender: 'male', status: 'inactive', notesKey: 'content.notes.youssef', notes: '', createdAt: '2023-11-01' },
  { id: 'p-sara', clinicId: demoClinicId, firstName: 'Sara', lastName: 'Ibrahim', email: 'sara.ibrahim@email.com', phone: '+966 55 741 8520', dateOfBirth: '1999-09-15', gender: 'female', status: 'active', notesKey: 'content.notes.sara', notes: '', createdAt: '2026-09-14' },
  { id: 'p-daniel', clinicId: demoClinicId, firstName: 'Daniel', lastName: 'Mensah', email: 'daniel.mensah@email.com', phone: '+966 55 159 7530', dateOfBirth: '1988-12-08', gender: 'male', status: 'active', notesKey: 'content.notes.daniel', notes: '', createdAt: '2026-08-02' },
  { id: 'p-hana', clinicId: demoClinicId, firstName: 'Hana', lastName: 'Qureshi', email: 'hana.qureshi@email.com', phone: '+966 55 808 4411', dateOfBirth: '1972-02-02', gender: 'female', status: 'active', notesKey: 'content.notes.hana', notes: '', createdAt: '2026-10-28' },
  { id: 'p-child', clinicId: demoClinicId, firstName: 'Faisal', lastName: 'Noor', email: 'parent.noor@email.com', phone: '+966 55 303 9090', dateOfBirth: '2016-05-19', gender: 'male', status: 'active', notesKey: 'content.notes.child', notes: '', createdAt: '2026-11-02' },
  { id: 'p-hayat-1', clinicId: 'c-hayat', firstName: 'Mona', lastName: 'Saleh', email: 'mona.saleh@email.com', phone: '+966 56 111 2020', dateOfBirth: '1990-08-09', gender: 'female', status: 'active', notesKey: 'content.notes.hayat1', notes: '', createdAt: '2026-10-04' },
  { id: 'p-hayat-2', clinicId: 'c-hayat', firstName: 'Tariq', lastName: 'Hassan', email: 'tariq.hassan@email.com', phone: '+966 56 444 3030', dateOfBirth: '1986-03-17', gender: 'male', status: 'active', notesKey: 'content.notes.hayat2', notes: '', createdAt: '2026-10-18' },
  { id: 'p-oasis-1', clinicId: 'c-oasis', firstName: 'Reem', lastName: 'Darwish', email: 'reem.darwish@email.com', phone: '+966 50 222 7878', dateOfBirth: '1995-12-01', gender: 'female', status: 'active', notesKey: 'content.notes.oasis1', notes: '', createdAt: '2026-09-30' },
  { id: 'p-smile-1', clinicId: 'c-smile', firstName: 'Nadine', lastName: 'Rashid', email: 'nadine.rashid@email.com', phone: '+966 55 611 9090', dateOfBirth: '1993-04-18', gender: 'female', status: 'active', notesKey: 'content.notes.smile1', notes: '', createdAt: '2026-08-12' },
  { id: 'p-hope-1', clinicId: 'c-hope', firstName: 'Bassam', lastName: 'Ali', email: 'bassam.ali@email.com', phone: '+966 56 333 4545', dateOfBirth: '1981-10-22', gender: 'male', status: 'active', notesKey: 'content.notes.hope1', notes: '', createdAt: '2026-09-05' },
]

const staff: StaffMember[] = [
  { id: 's-nora', clinicId: demoClinicId, firstName: 'Nora', lastName: 'Saleh', email: 'nora.saleh@alnoor.clinic', phone: '+966 55 100 1001', role: 'clinic-admin', status: 'active' },
  { id: 's-huda', clinicId: demoClinicId, firstName: 'Huda', lastName: 'Rahman', email: 'huda.rahman@alnoor.clinic', phone: '+966 55 100 1002', role: 'receptionist', status: 'active' },
  { id: 's-maha', clinicId: demoClinicId, firstName: 'Maha', lastName: 'Idris', email: 'maha.idris@alnoor.clinic', phone: '+966 55 100 1003', role: 'nurse', status: 'active' },
  { id: 's-adel', clinicId: demoClinicId, firstName: 'Adel', lastName: 'Karim', email: 'adel.karim@alnoor.clinic', phone: '+966 55 100 1004', role: 'accountant', status: 'active' },
  { id: 's-rami', clinicId: demoClinicId, firstName: 'Rami', lastName: 'Saleh', email: 'rami.saleh@alnoor.clinic', phone: '+966 55 100 1005', role: 'nurse', status: 'invited' },
]

const appointments: Appointment[] = [
  { id: 'a-today-1', clinicId: demoClinicId, patientId: 'p-amina', doctorId: 'd-noura', serviceId: 'sv-ecg', date: '2026-11-21', time: '09:00', status: 'confirmed', source: 'reception', reasonKey: 'content.reasons.pressure', reason: '' },
  { id: 'a-today-2', clinicId: demoClinicId, patientId: 'p-omar', doctorId: 'd-noura', serviceId: 'sv-consult', date: '2026-11-21', time: '10:30', status: 'pending', source: 'reception', reasonKey: 'content.reasons.pressure', reason: '' },
  { id: 'a-today-3', clinicId: demoClinicId, patientId: 'p-sara', doctorId: 'd-samir', serviceId: 'sv-skin', date: '2026-11-21', time: '13:00', status: 'confirmed', source: 'reception', reasonKey: 'content.reasons.skin', reason: '' },
  { id: 'a-y1', clinicId: demoClinicId, patientId: 'p-layla', doctorId: 'd-lina', serviceId: 'sv-child', date: '2026-11-20', time: '11:00', status: 'completed', source: 'reception', reasonKey: 'content.reasons.child', reason: '' },
  { id: 'a-y2', clinicId: demoClinicId, patientId: 'p-daniel', doctorId: 'd-karim', serviceId: 'sv-consult', date: '2026-11-18', time: '09:30', status: 'completed', source: 'reception', reasonKey: 'content.reasons.checkup', reason: '' },
  { id: 'a-n1', clinicId: demoClinicId, patientId: 'p-hana', doctorId: 'd-lina', serviceId: 'sv-consult', date: '2026-11-22', time: '09:00', status: 'confirmed', source: 'reception', reasonKey: 'content.reasons.checkup', reason: '' },
  { id: 'a-n2', clinicId: demoClinicId, patientId: 'p-amina', doctorId: 'd-noura', serviceId: 'sv-ecg', date: '2026-11-23', time: '15:00', status: 'pending', source: 'online', reasonKey: 'content.reasons.pressure', reason: '' },
  { id: 'a-c1', clinicId: demoClinicId, patientId: 'p-youssef', doctorId: 'd-karim', serviceId: 'sv-consult', date: '2026-11-17', time: '14:00', status: 'cancelled', source: 'reception', reasonKey: 'content.reasons.checkup', reason: '' },
  { id: 'a-ns1', clinicId: demoClinicId, patientId: 'p-daniel', doctorId: 'd-karim', serviceId: 'sv-consult', date: '2026-11-16', time: '10:00', status: 'no-show', source: 'reception', reasonKey: 'content.reasons.checkup', reason: '' },
  { id: 'a-n3', clinicId: demoClinicId, patientId: 'p-sara', doctorId: 'd-samir', serviceId: 'sv-skin', date: '2026-11-25', time: '11:30', status: 'confirmed', source: 'online', reasonKey: 'content.reasons.allergy', reason: '' },
  { id: 'a-old', clinicId: demoClinicId, patientId: 'p-omar', doctorId: 'd-noura', serviceId: 'sv-consult', date: '2026-11-12', time: '09:00', status: 'completed', source: 'reception', reasonKey: 'content.reasons.pressure', reason: '' },
  { id: 'a-far', clinicId: demoClinicId, patientId: 'p-layla', doctorId: 'd-lina', serviceId: 'sv-child', date: '2026-11-28', time: '16:00', status: 'pending', source: 'reception', reasonKey: 'content.reasons.child', reason: '' },
  { id: 'a-oct', clinicId: demoClinicId, patientId: 'p-amina', doctorId: 'd-noura', serviceId: 'sv-ecg', date: '2026-10-20', time: '10:00', status: 'completed', source: 'reception', reasonKey: 'content.reasons.checkup', reason: '' },
  { id: 'a-sep', clinicId: demoClinicId, patientId: 'p-sara', doctorId: 'd-samir', serviceId: 'sv-skin', date: '2026-09-15', time: '11:00', status: 'completed', source: 'online', reasonKey: 'content.reasons.skin', reason: '' },
  { id: 'a-hayat-1', clinicId: 'c-hayat', patientId: 'p-hayat-1', doctorId: 'd-hana', serviceId: 'sv-hayat-consult', date: '2026-11-22', time: '10:00', status: 'confirmed', source: 'reception', reasonKey: 'content.reasons.checkup', reason: '' },
  { id: 'a-oasis-1', clinicId: 'c-oasis', patientId: 'p-oasis-1', doctorId: 'd-faisal', serviceId: 'sv-oasis-clean', date: '2026-11-24', time: '12:00', status: 'pending', source: 'online', reasonKey: 'content.reasons.cleaning', reason: '' },
  { id: 'a-smile-1', clinicId: 'c-smile', patientId: 'p-smile-1', doctorId: 'd-rania', serviceId: 'sv-smile-clean', date: '2026-11-23', time: '11:00', status: 'confirmed', source: 'reception', reasonKey: 'content.reasons.cleaning', reason: '' },
  { id: 'a-smile-2', clinicId: 'c-smile', patientId: 'p-smile-1', doctorId: 'd-yazid', serviceId: 'sv-smile-braces', date: '2026-11-24', time: '14:00', status: 'pending', source: 'online', reasonKey: 'content.reasons.braces', reason: '' },
  { id: 'a-hope-1', clinicId: 'c-hope', patientId: 'p-hope-1', doctorId: 'd-jad', serviceId: 'sv-hope-consult', date: '2026-11-22', time: '09:00', status: 'confirmed', source: 'reception', reasonKey: 'content.reasons.checkup', reason: '' },
  { id: 'a-hope-2', clinicId: 'c-hope', patientId: 'p-hope-1', doctorId: 'd-maya', serviceId: 'sv-hope-child', date: '2026-11-25', time: '10:30', status: 'pending', source: 'online', reasonKey: 'content.reasons.child', reason: '' },
]

const records: MedicalRecord[] = [
  { id: 'r-omar', clinicId: demoClinicId, patientId: 'p-omar', doctorId: 'd-noura', date: '2026-11-12', reasonKey: 'content.reasons.pressure', reason: '', diagnosisKey: 'content.diagnosis.hypertension', diagnosis: '', notesKey: 'content.visitNotes.omar', notes: '', treatment: '', bloodPressure: '138/86', heartRate: 78, temperature: 36.7 },
  { id: 'r-sara', clinicId: demoClinicId, patientId: 'p-sara', doctorId: 'd-samir', date: '2026-09-15', reasonKey: 'content.reasons.skin', reason: '', diagnosisKey: 'content.diagnosis.dermatitis', diagnosis: '', notesKey: 'content.visitNotes.sara', notes: '', treatment: '', bloodPressure: '118/74', heartRate: 72, temperature: 36.6 },
  { id: 'r-layla', clinicId: demoClinicId, patientId: 'p-layla', doctorId: 'd-lina', date: '2026-11-20', reasonKey: 'content.reasons.child', reason: '', diagnosisKey: 'content.diagnosis.wellness', diagnosis: '', notesKey: 'content.visitNotes.layla', notes: '', treatment: '', bloodPressure: '100/64', heartRate: 92, temperature: 36.8 },
  { id: 'r-amina', clinicId: demoClinicId, patientId: 'p-amina', doctorId: 'd-noura', date: '2026-10-20', reasonKey: 'content.reasons.checkup', reason: '', diagnosisKey: 'content.diagnosis.stable', diagnosis: '', notesKey: 'content.visitNotes.amina', notes: '', treatment: '', bloodPressure: '122/78', heartRate: 70, temperature: 36.5 },
  { id: 'r-daniel', clinicId: demoClinicId, patientId: 'p-daniel', doctorId: 'd-karim', date: '2026-11-18', reasonKey: 'content.reasons.checkup', reason: '', diagnosisKey: 'content.diagnosis.stable', diagnosis: '', notesKey: 'content.visitNotes.daniel', notes: '', treatment: '', bloodPressure: '128/82', heartRate: 76, temperature: 36.6 },
]

const invoices: Invoice[] = [
  { id: 'inv-jun-1', clinicId: demoClinicId, patientId: 'p-amina', number: 'INV-2401', issuedOn: '2026-06-04', dueOn: '2026-06-14', items: [line('content.services.consult', 10, 150), line('content.services.ecg', 8, 200), line('content.services.followUp', 12, 100)] },
  { id: 'inv-jun-2', clinicId: demoClinicId, patientId: 'p-omar', number: 'INV-2402', issuedOn: '2026-06-18', dueOn: '2026-06-28', items: [line('content.services.consult', 12, 150), line('content.services.followUp', 16, 100)] },
  { id: 'inv-jul-1', clinicId: demoClinicId, patientId: 'p-sara', number: 'INV-2403', issuedOn: '2026-07-06', dueOn: '2026-07-16', items: [line('content.services.skinExam', 12, 180), line('content.services.consult', 10, 150)] },
  { id: 'inv-jul-2', clinicId: demoClinicId, patientId: 'p-daniel', number: 'INV-2404', issuedOn: '2026-07-20', dueOn: '2026-07-30', items: [line('content.services.consult', 14, 150), line('content.services.followUp', 18, 100)] },
  { id: 'inv-aug-1', clinicId: demoClinicId, patientId: 'p-layla', number: 'INV-2405', issuedOn: '2026-08-05', dueOn: '2026-08-15', items: [line('content.services.childCheck', 16, 140), line('content.services.consult', 8, 150)] },
  { id: 'inv-aug-2', clinicId: demoClinicId, patientId: 'p-hana', number: 'INV-2406', issuedOn: '2026-08-19', dueOn: '2026-08-29', items: [line('content.services.consult', 16, 150), line('content.services.followUp', 14, 100)] },
  { id: 'inv-sep-1', clinicId: demoClinicId, patientId: 'p-amina', number: 'INV-2407', issuedOn: '2026-09-03', dueOn: '2026-09-13', items: [line('content.services.ecg', 12, 200), line('content.services.consult', 10, 150)] },
  { id: 'inv-sep-2', clinicId: demoClinicId, patientId: 'p-omar', number: 'INV-2408', issuedOn: '2026-09-17', dueOn: '2026-09-27', items: [line('content.services.consult', 18, 150), line('content.services.followUp', 16, 100)] },
  { id: 'inv-oct-1', clinicId: demoClinicId, patientId: 'p-sara', number: 'INV-2409', issuedOn: '2026-10-06', dueOn: '2026-10-16', items: [line('content.services.skinExam', 14, 180), line('content.services.consult', 12, 150)] },
  { id: 'inv-oct-2', clinicId: demoClinicId, patientId: 'p-daniel', number: 'INV-2410', issuedOn: '2026-10-21', dueOn: '2026-10-31', items: [line('content.services.consult', 16, 150), line('content.services.followUp', 20, 100)] },
  { id: 'inv-nov-1', clinicId: demoClinicId, patientId: 'p-amina', number: 'INV-2411', issuedOn: '2026-11-02', dueOn: '2026-11-12', items: [line('content.services.ecg', 6, 200), line('content.services.consult', 8, 150)] },
  { id: 'inv-nov-2', clinicId: demoClinicId, patientId: 'p-omar', number: 'INV-2412', issuedOn: '2026-11-08', dueOn: '2026-11-18', items: [line('content.services.consult', 10, 150), line('content.services.followUp', 8, 100)] },
  { id: 'inv-overdue', clinicId: demoClinicId, patientId: 'p-sara', number: 'INV-2413', issuedOn: '2026-10-28', dueOn: '2026-11-05', items: [line('content.services.skinExam', 4, 180), line('content.services.consult', 4, 150)] },
  { id: 'inv-open', clinicId: demoClinicId, patientId: 'p-layla', number: 'INV-2414', issuedOn: '2026-11-18', dueOn: '2026-11-28', items: [line('content.services.childCheck', 4, 140), line('content.services.consult', 4, 150)] },
]

const payments: Payment[] = [
  { id: 'pay-jun-1', clinicId: demoClinicId, invoiceId: 'inv-jun-1', amount: 4300, method: 'card', paidOn: '2026-06-10' },
  { id: 'pay-jun-2', clinicId: demoClinicId, invoiceId: 'inv-jun-2', amount: 3400, method: 'transfer', paidOn: '2026-06-22' },
  { id: 'pay-jul-1', clinicId: demoClinicId, invoiceId: 'inv-jul-1', amount: 3660, method: 'card', paidOn: '2026-07-09' },
  { id: 'pay-jul-2', clinicId: demoClinicId, invoiceId: 'inv-jul-2', amount: 3900, method: 'cash', paidOn: '2026-07-24' },
  { id: 'pay-aug-1', clinicId: demoClinicId, invoiceId: 'inv-aug-1', amount: 3440, method: 'card', paidOn: '2026-08-08' },
  { id: 'pay-aug-2', clinicId: demoClinicId, invoiceId: 'inv-aug-2', amount: 3800, method: 'transfer', paidOn: '2026-08-22' },
  { id: 'pay-sep-1', clinicId: demoClinicId, invoiceId: 'inv-sep-1', amount: 3900, method: 'card', paidOn: '2026-09-07' },
  { id: 'pay-sep-2', clinicId: demoClinicId, invoiceId: 'inv-sep-2', amount: 4300, method: 'transfer', paidOn: '2026-09-21' },
  { id: 'pay-oct-1', clinicId: demoClinicId, invoiceId: 'inv-oct-1', amount: 4320, method: 'card', paidOn: '2026-10-10' },
  { id: 'pay-oct-2', clinicId: demoClinicId, invoiceId: 'inv-oct-2', amount: 4400, method: 'cash', paidOn: '2026-10-25' },
  { id: 'pay-nov-1', clinicId: demoClinicId, invoiceId: 'inv-nov-1', amount: 2400, method: 'card', paidOn: '2026-11-04' },
  { id: 'pay-nov-2', clinicId: demoClinicId, invoiceId: 'inv-nov-2', amount: 900, method: 'cash', paidOn: '2026-11-16' },
]

const activities: Activity[] = [
  { id: 'act-1', clinicId: demoClinicId, messageKey: 'activity.appointmentBooked', name: 'Amina Hassan', createdAt: '2026-11-21T08:10:00' },
  { id: 'act-2', clinicId: demoClinicId, messageKey: 'activity.paymentReceived', name: 'Omar Nasser', createdAt: '2026-11-16T13:20:00' },
  { id: 'act-3', clinicId: demoClinicId, messageKey: 'activity.patientAdded', name: 'Faisal Noor', createdAt: '2026-11-02T09:40:00' },
  { id: 'act-4', clinicId: demoClinicId, messageKey: 'activity.recordAdded', name: 'Layla Karim', createdAt: '2026-11-20T11:45:00' },
  { id: 'act-5', clinicId: demoClinicId, messageKey: 'activity.appointmentCompleted', name: 'Daniel Mensah', createdAt: '2026-11-18T10:05:00' },
  { id: 'act-6', clinicId: demoClinicId, messageKey: 'activity.appointmentBooked', name: 'Sara Ibrahim', createdAt: '2026-11-19T16:12:00' },
]

const notifications: AppNotification[] = [
  { id: 'n-1', titleKey: 'notifications.appointmentSoon.title', bodyKey: 'notifications.appointmentSoon.body', name: 'Amina Hassan', createdAt: '2026-11-21T07:40:00', read: false },
  { id: 'n-2', titleKey: 'notifications.newBooking.title', bodyKey: 'notifications.newBooking.body', name: 'Sara Ibrahim', createdAt: '2026-11-19T16:12:00', read: false },
  { id: 'n-3', titleKey: 'notifications.payment.title', bodyKey: 'notifications.payment.body', name: 'Omar Nasser', createdAt: '2026-11-16T13:20:00', read: true },
  { id: 'n-4', titleKey: 'notifications.invoiceDue.title', bodyKey: 'notifications.invoiceDue.body', name: 'Layla Karim', createdAt: '2026-11-18T09:00:00', read: false },
]

export const seed = {
  clinics,
  specialties,
  services,
  doctors,
  patients,
  staff,
  appointments,
  records,
  invoices,
  payments,
  activities,
  notifications,
}

export type ClinicDatabase = typeof seed
