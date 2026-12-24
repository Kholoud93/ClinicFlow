import type { PaymentMethod } from './billing.types.ts'
import type { Department } from './department.types.ts'

/** First visit, follow-up or treatment session ('' on visits booked before this existed). */
export const visitTypes = ['first', 'follow-up', 'session', 'test'] as const
export type VisitType = (typeof visitTypes)[number]

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'arrived'
  | 'in-session'
  | 'completed'
  | 'cancelled'
  | 'no-show'

export type BookingSource = 'reception' | 'online'

export const appointmentModes = ['in-person', 'online'] as const
export type AppointmentMode = (typeof appointmentModes)[number]

/** How often a recurring series repeats ('' books a single session). */
export const repeatOptions = ['', 'week', '2weeks', 'custom'] as const
export const repeatUnits = ['day', 'week', 'month'] as const
export type RepeatEvery = (typeof repeatOptions)[number]

export type Appointment = {
  id: string
  /** Booked, but the deposit given at booking could not be recorded. */
  depositRefused?: boolean
  clinicId: string
  patientId: string
  doctorId: string
  serviceId: string
  department: Department
  date: string
  time: string
  /** When the visit ends (may pass 24:00 for one running past midnight). */
  endTime?: string
  /** A test booked without a clinician, only filed under one: it doesn't take their time. */
  filedOnly?: boolean
  status: AppointmentStatus
  source: BookingSource
  reasonKey: string
  reason: string
  patientPackageId: string | null
  /** Pulses a pulse-charged session used (null: not recorded yet), and how many the patient's packages covered. */
  pulses: number | null
  pulsesFromPackages: number
  /** The contract paying for the visit (insurer, company, syndicate); null = the patient pays cash. */
  contractId: string | null
  approvalNumber: string
  /** Paid ahead to hold the booking; the visit's invoice uses it. */
  deposit: AppointmentDeposit | null
  mode: AppointmentMode
  visitType: VisitType | ''
  /** Booked for the day with a clinician who sees patients in arrival order (no set hour). */
  byArrival?: boolean
  meetingUrl: string
  seriesId: string | null
  reminderSentAt: string | null
  /** When the front desk last sent a WhatsApp reminder by hand. */
  whatsappRemindedAt: string | null
  confirmationSentAt: string | null
  followUpOn: string
  /** For the patient's own page about this visit: /v/<visitToken>. */
  visitToken: string
  followUpContactedAt: string | null
  followUpClosedAt: string | null
  /** When the patient checked in, went in and came out. */
  arrivedAt?: string | null
  startedAt?: string | null
  finishedAt?: string | null
}

export type AppointmentDeposit = { amount: number; method: PaymentMethod; paidOn: string }

/** How a deposit is usually paid. */
export const depositMethods = ['cash', 'wallet', 'instapay'] as const

export const appointmentStatuses: AppointmentStatus[] = ['pending', 'confirmed', 'arrived', 'in-session', 'completed', 'cancelled', 'no-show']

/** A day-view appointment with the names the front desk needs. */
export type DayAppointment = Appointment & {
  endTime: string
  patientName: string
  patientPhone: string
  patientFileNumber: number | null
  doctorName: string
  serviceName: string
  /** For a patient waiting today: how many are before them and roughly how long. */
  queue: { ahead: number; waitMinutes: number; booked?: boolean } | null
  /** By arrival order: the patient's number on the day, from when they reached the clinic. */
  arrivalNumber?: number | null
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
  visitType: VisitType | ''
  /** Booked for the day with a clinician who sees patients in arrival order (no set hour). */
  byArrival?: boolean
  meetingUrl: string
  repeatEvery: RepeatEvery
  repeatCount: number
  /** A custom repeat: every `repeatInterval` days, weeks or months. */
  repeatInterval?: number
  repeatUnit?: (typeof repeatUnits)[number]
  /** '' = cash. */
  contractId: string
  approvalNumber: string
  /** A deposit taken with a new booking (0 = none). */
  depositAmount: number
  depositMethod: PaymentMethod
}

export type SeriesResult = {
  created: Appointment[]
  skipped: Array<{ date: string; reason: string }>
  /** Some sessions stayed booked, but the deposit could not be recorded. */
  depositRefused?: boolean
}
