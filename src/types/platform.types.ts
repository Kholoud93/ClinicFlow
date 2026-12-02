import type { ClinicType } from './clinic-type.ts'
import type { Department } from './department.types.ts'
import type { ClinicPlan, ClinicStatus } from './clinic.types.ts'
import type { WorkingHours } from './doctor.types.ts'

export type SubscriptionStatus = 'active' | 'trial' | 'past_due' | 'cancelled'

export type PlatformOwner = {
  id: string
  fullName: string
  email: string
  phone: string
  membership?: {
    id: string
    role: string
    status: string
    clinicId: string
  }
}

export type PlatformSpecialty = {
  id: string
  clinicId: string
  department: Department
  name: string
  description: string
  active: boolean
}

export type PlatformSpecialtyInput = {
  name: string
  department: Department
}

export type PlatformClinic = {
  id: string
  name: string
  slug: string
  type: ClinicType
  description: string
  logo: string
  phone: string
  email: string
  website: string
  address: string
  area: string
  buildingNumber: string
  mapsUrl: string
  city: string
  country: string
  timezone: string
  status: ClinicStatus
  plan: ClinicPlan
  monthlyFee: number
  subscriptionStatus: SubscriptionStatus
  subscriptionStartsAt: string | null
  subscriptionEndsAt: string | null
  workingHours: WorkingHours[]
  createdAt: string
  updatedAt: string
  owner?: PlatformOwner | null
  specialties?: string[] | PlatformSpecialty[]
}

export type PlatformClinicDetails = {
  clinic: PlatformClinic
  owner: PlatformOwner | null
  specialties: PlatformSpecialty[]
  patients: number
  doctors: Array<{
    id: string
    firstName: string
    lastName: string
    status: string
    specialtyId?: string
  }>
}

export type PlatformClinicFormValues = {
  name: string
  slug: string
  type: ClinicType
  description: string
  logo: string
  phone: string
  email: string
  website: string
  country: string
  city: string
  area: string
  address: string
  buildingNumber: string
  mapsUrl: string
  specialties: PlatformSpecialtyInput[]
  customSpecialty: string
  customSpecialtyDepartment: Department
  ownerFullName: string
  ownerEmail: string
  ownerPhone: string
  ownerPassword: string
  reuseExistingOwner: boolean
  workingHours: WorkingHours[]
  plan: ClinicPlan
  monthlyFee: number
  subscriptionStatus: SubscriptionStatus
  subscriptionStartsAt: string
  subscriptionEndsAt: string
  status: ClinicStatus
}

export type PlatformClinicsResponse = {
  items: PlatformClinic[]
  page: number
  limit: number
  total: number
  totalPages: number
}

export type PlatformStats = {
  totalClinics: number
  activeClinics: number
  trialClinics: number
  suspendedClinics: number
  mrr: number
  clinics: PlatformClinic[]
}
