import type { AppointmentMode, VisitType } from './appointment.types.ts'
import type { Department } from './department.types.ts'

export type Specialty = {
  id: string
  clinicId: string
  department: Department
  nameKey: string
  name: string
  descriptionKey: string
  description: string
  active: boolean
  // Deleted by the clinic owner; kept only so old visits still show its name.
  deleted?: boolean
}

export type SpecialtyFormValues = {
  department: Department
  name: string
  description: string
  active: boolean
}

export type Currency = 'EGP' | 'USD'

export type ClinicService = {
  id: string
  clinicId: string
  specialtyId: string
  department: Department
  nameKey: string
  name: string
  durationMinutes: number
  price: number
  /** Where the visit happens. */
  mode: AppointmentMode
  /** The kind of visit this service usually is ('' = follow-up). */
  visitType: VisitType | ''
  /** Dollar prices (online sessions for patients abroad) are billed and reported apart from pounds. */
  currency: Currency
  /** An operation (surgery or procedure); contracts cover these only for doctors they name. */
  surgery: boolean
  /** Charged by the pulse (laser): 0 means a flat-price service. */
  pricePerPulse: number
  /** Every clinician's share of it (finance roles only); percent null: each clinician's own share. */
  doctorShare?: ServiceDoctorShare
  active: boolean
  /** Offered on the clinic's booking site. */
  onSite?: boolean
  // Deleted by the clinic owner; kept only so old visits still show its name.
  deleted?: boolean
}

export type ServiceDoctorShare = {
  percent: number | null
  /** Taken off the price before the percent: a fixed amount, a percentage, or an amount per pulse. */
  deduct: number
  deductType: 'fixed' | 'percent' | 'per-pulse'
}

export type ServiceFormValues = {
  specialtyId: string
  name: string
  durationMinutes: number
  price: number
  mode: AppointmentMode
  /** The kind of visit this service usually is ('' = follow-up). */
  visitType: VisitType | ''
  currency: Currency
  surgery: boolean
  pricePerPulse: number
  active: boolean
  onSite: boolean
  /** Sent only by those who may set it. */
  doctorShare?: ServiceDoctorShare
}
