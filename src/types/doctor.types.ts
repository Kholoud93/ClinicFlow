import type { Department } from './department.types.ts'

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type WorkingHours = {
  day: Weekday
  enabled: boolean
  start: string
  end: string
}

export type DoctorStatus = 'active' | 'on-leave'

export type Doctor = {
  id: string
  clinicId: string
  /** Profile photo from the clinician's account ('' = none). */
  photo?: string
  firstName: string
  lastName: string
  /** The name in Arabic for messages to patients ('' = the name as it is). */
  nameAr?: string
  /** The first specialty; use specialtyIds for all of them. */
  specialtyId: string
  specialtyIds: string[]
  department: Department
  email: string
  phone: string
  status: DoctorStatus
  /** Removed by the owner or an admin; kept only so old visits show the name. */
  deleted?: boolean
  yearsExperience: number
  bioKey: string
  bio: string
  serviceIds: string[]
  workingHours: WorkingHours[]
  /** Sees patients in arrival order: visits are booked for a day, not an hour. */
  byArrival?: boolean
}

export type DoctorFormValues = {
  firstName: string
  lastName: string
  nameAr: string
  specialtyIds: string[]
  email: string
  phone: string
  status: DoctorStatus
  yearsExperience: number
  bio: string
  serviceIds: string[]
  workingHours: WorkingHours[]
  /** Sees patients in arrival order: visits are booked for a day, not an hour. */
  byArrival?: boolean
}

/** Columns a clinician spreadsheet may carry; the specialty column is matched to an id in the app. */
export const doctorImportFields = ['fullName', 'firstName', 'lastName', 'specialty', 'email', 'phone', 'yearsExperience', 'bio'] as const

export type DoctorImportField = (typeof doctorImportFields)[number]

/** One row as sent to the API: raw text, with the specialty already resolved to an id. */
export type DoctorImportRow = { line: number; specialtyId?: string } & Partial<Record<Exclude<DoctorImportField, 'specialty'>, string>>

export type DoctorImportRowResult = {
  line: number
  status: 'ready' | 'created' | 'duplicate' | 'invalid'
  duplicateOf: '' | 'existing' | 'file'
  errors: ('name' | 'email' | 'phone' | 'specialty')[]
  warnings: 'years'[]
  firstName: string
  lastName: string
  email: string
  phone: string
  specialtyId: string
}

export type DoctorImportResult = {
  dryRun: boolean
  total: number
  ready: number
  created: number
  duplicates: number
  invalid: number
  rows: DoctorImportRowResult[]
}
