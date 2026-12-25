import type { Appointment } from '../../../types/appointment.types.ts'
import type { Specialty, ClinicService } from '../../../types/catalog.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'

export type BookingStep = 'landing' | 'specialty' | 'doctor' | 'schedule' | 'details' | 'done'

export type BookingCatalog = {
  clinic: Clinic
  specialties: Specialty[]
  doctors: Doctor[]
  services: ClinicService[]
  appointments: Appointment[]
}

export type BookingPatientValues = {
  firstName: string
  lastName: string
  phone: string
  email: string
  gender: 'female' | 'male'
  dateOfBirth: string
  reason: string
  /** On a clinic's own site: the phone's country and the nationality (ISO codes). */
  phoneCountry?: string
  nationality?: string
}

export type BookingSelection = {
  specialtyId: string
  doctorId: string
  date: string
  time: string
  reference: string
}
