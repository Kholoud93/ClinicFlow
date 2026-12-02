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
  firstName: string
  lastName: string
  specialtyId: string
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
  specialtyId: string
  email: string
  phone: string
  status: DoctorStatus
  bio: string
  serviceIds: string[]
  workingHours: WorkingHours[]
}
