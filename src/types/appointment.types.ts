import type { Department } from './department.types.ts'

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'no-show'

export type BookingSource = 'reception' | 'online'

export const appointmentModes = ['in-person', 'online'] as const
export type AppointmentMode = (typeof appointmentModes)[number]

/** How often a recurring series repeats ('' books a single session). */
export const repeatOptions = ['', 'week', '2weeks'] as const
export type RepeatEvery = (typeof repeatOptions)[number]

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
  mode: AppointmentMode
  meetingUrl: string
  seriesId: string | null
  reminderSentAt: string | null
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
  mode: AppointmentMode
  meetingUrl: string
  repeatEvery: RepeatEvery
  repeatCount: number
}

export type SeriesResult = {
  created: Appointment[]
  skipped: Array<{ date: string; reason: string }>
}
