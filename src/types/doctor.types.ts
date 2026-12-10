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
  /** The first specialty; use specialtyIds for all of them. */
  specialtyId: string
  specialtyIds: string[]
  department: Department
  email: string
  phone: string
  status: DoctorStatus
  yearsExperience: number
  bioKey: string
  bio: string
  serviceIds: string[]
  workingHours: WorkingHours[]
}

export type DoctorFormValues = {
  firstName: string
  lastName: string
  specialtyIds: string[]
  email: string
  phone: string
  status: DoctorStatus
  yearsExperience: number
  bio: string
  serviceIds: string[]
  workingHours: WorkingHours[]
}
