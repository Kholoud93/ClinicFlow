import type { Department } from './department.types.ts'

export const enrollmentStatuses = ['active', 'completed', 'expired', 'cancelled'] as const
export type EnrollmentStatus = (typeof enrollmentStatuses)[number]

/** What a package holds: sessions, or pulses (laser) used across sessions. */
export type PackageUnit = 'sessions' | 'pulses'

export type SessionPackage = {
  id: string
  clinicId: string
  department: Department
  name: string
  description: string
  unit: PackageUnit
  sessionCount: number
  pulseCount: number
  price: number
  validityDays: number
  /** Set: the package lasts this many calendar months. */
  validityMonths: number | null
  /** Visits of these services draw a session when they finish. Empty: therapy sessions only. */
  serviceIds: string[]
  active: boolean
}

export type PackageFormValues = {
  department: Department
  name: string
  description: string
  unit: PackageUnit
  sessionCount: number
  pulseCount: number
  price: number
  validityMonths: number
  serviceIds: string[]
  active: boolean
}

export type PatientPackage = {
  id: string
  clinicId: string
  packageId: string
  patientId: string
  purchasedOn: string
  expiresOn: string
  unit: PackageUnit
  sessionsTotal: number
  sessionsUsed: number
  pulsesTotal: number
  pulsesUsed: number
  status: EnrollmentStatus
  invoiceId: string | null
}

export type EnrollmentFormValues = {
  packageId: string
  patientId: string
  purchasedOn: string
}
