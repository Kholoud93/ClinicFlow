import type { Department } from './department.types.ts'

export const enrollmentStatuses = ['active', 'completed', 'expired', 'cancelled'] as const
export type EnrollmentStatus = (typeof enrollmentStatuses)[number]

export type SessionPackage = {
  id: string
  clinicId: string
  department: Department
  name: string
  description: string
  sessionCount: number
  price: number
  validityDays: number
  /** Visits of these services draw a session when they finish. Empty: therapy sessions only. */
  serviceIds: string[]
  active: boolean
}

export type PackageFormValues = {
  department: Department
  name: string
  description: string
  sessionCount: number
  price: number
  validityDays: number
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
  sessionsTotal: number
  sessionsUsed: number
  status: EnrollmentStatus
  invoiceId: string | null
}

export type EnrollmentFormValues = {
  packageId: string
  patientId: string
  purchasedOn: string
}
