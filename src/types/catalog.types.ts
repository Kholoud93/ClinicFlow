import type { AppointmentMode } from './appointment.types.ts'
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
}

export type SpecialtyFormValues = {
  department: Department
  name: string
  description: string
  active: boolean
}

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
  active: boolean
}

export type ServiceFormValues = {
  specialtyId: string
  name: string
  durationMinutes: number
  price: number
  mode: AppointmentMode
  active: boolean
}
