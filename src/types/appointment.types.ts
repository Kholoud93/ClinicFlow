import type { Department } from './department.types.ts'

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'no-show'

export type BookingSource = 'reception' | 'online'

export type Appointment = {
  id: string
  clinicId: string
  patientId: string
  doctorId: string
  serviceId: string
  department: Department
  date: string
  time: string
  status: AppointmentStatus
  source: BookingSource
  reasonKey: string
  reason: string
  patientPackageId: string | null
}

export type AppointmentFormValues = {
  patientId: string
  doctorId: string
  serviceId: string
  date: string
  time: string
  status: AppointmentStatus
  source: BookingSource
  reason: string
}
