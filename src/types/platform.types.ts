import type { ClinicType } from './clinic-type.ts'
import type { Department } from './department.types.ts'
import type { ClinicPlan, ClinicStatus } from './clinic.types.ts'
import type { WorkingHours } from './doctor.types.ts'

export type ClinicStructure = 'clinic' | 'complex'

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
  structure?: ClinicStructure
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
  annualFee: number
  discount: SubscriptionDiscount
  subscriptionStatus: SubscriptionStatus
  subscriptionStartsAt: string | null
  subscriptionEndsAt: string | null
  workingHours: WorkingHours[]
  createdAt: string
  updatedAt: string
  owner?: PlatformOwner | null
  specialties?: string[] | PlatformSpecialty[]
  /** List rows only. */
  patients?: number
  recentAppointments?: number
  lastActivityAt?: string | null
}

/** A renewal adds a billing cycle (what it costs and what was paid then); a collection is money received later. */
export type PlatformPayment = {
  id: string
  kind: 'renewal' | 'collection'
  amountDue: number
  amount: number
  method: PaymentMethod | ''
  paidAt: string
  periodEndsAt: string | null
  note: string
  recordedBy: string
}

export const paymentMethods = ['cash', 'instapay', 'vodafone-cash', 'bank-transfer'] as const
export type PaymentMethod = (typeof paymentMethods)[number]

export const discountModes = ['none', 'first-percent', 'every-percent', 'first-price'] as const
export type DiscountMode = (typeof discountModes)[number]
/** How the price agreed with a clinic differs from its list fee. */
export type SubscriptionDiscount = { mode: DiscountMode; percent: number; firstPrice: number }

export type LedgerTotals = { due: number; paid: number; outstanding: number; credit: number }

export type PaymentChange = { method?: PaymentMethod; amount?: number; amountDue?: number; paidAt?: string; periodEndsAt?: string; note?: string }

export type CollectionsOverview = {
  totals: { receivedThisMonth: number; receivedThisYear: number; received: number; outstanding: number; owing: number }
  clinics: Array<LedgerTotals & {
    id: string
    name: string
    plan: ClinicPlan
    status: ClinicStatus
    subscriptionStatus: SubscriptionStatus
    subscriptionEndsAt: string | null
    discount: SubscriptionDiscount
    nextPrice: number
    lastPaidAt: string | null
  }>
}

export type PlatformLogEntry = {
  id: string
  actorName: string
  action: string
  clinicId: string | null
  clinicName: string
  detail: string
  createdAt: string
}

export type PlatformClinicDetails = {
  clinic: PlatformClinic
  owner: PlatformOwner | null
  specialties: PlatformSpecialty[]
  patients: number
  adminNotes: string
  discount: SubscriptionDiscount
  balance: LedgerTotals
  /** What the next renewal costs after the discount. */
  nextPrice: number
  payments: PlatformPayment[]
  usage: {
    staff: number
    appointmentsThisMonth: number
    invoicesThisMonth: number
    lastActivityAt: string | null
  }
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
  structure: ClinicStructure
  description: string
  logo: string
  /** A new logo to upload (data URL), null to remove it, undefined to keep it. */
  logoUpload?: string | null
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
  annualFee: number
  discount: SubscriptionDiscount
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
  arr: number
  clinics: PlatformClinic[]
  newThisMonth: number
  renewals: Array<Pick<PlatformClinic, 'id' | 'name' | 'plan' | 'annualFee' | 'subscriptionStatus' | 'subscriptionEndsAt'>>
  dormant: Array<{ id: string; name: string; city: string; lastActivityAt: string | null }>
  income: Array<{ month: string; total: number }>
  /** Sign-ins to the public demo; counts only. */
  demoVisits?: DemoVisits
}

export type DemoVisits = {
  today: number
  week: number
  month: number
  roles: Partial<Record<'owner' | 'doctor' | 'receptionist', number>>
  lastAt: string | null
}
