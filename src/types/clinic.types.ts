import type { ClinicType } from './clinic-type.ts'
import type { WorkingHours } from './doctor.types.ts'
import type { SpecialtyTool } from './specialty-tools.types.ts'

export type ClinicStatus = 'active' | 'suspended' | 'trial'
export type ClinicPlan = 'monthly' | 'yearly'

export type Clinic = {
  id: string
  /** Public URL of the clinic logo, or '' when none is set. */
  logo: string
  slug: string
  type: ClinicType
  name: string
  city: string
  country: string
  phone: string
  email: string
  address: string
  status: ClinicStatus
  plan: ClinicPlan
  annualFee: number
  renewalDate: string
  createdAt: string
  descriptionKey: string
  description: string
  /** The name in Arabic for messages to patients ('' = the name as it is). */
  nameAr?: string
  timezone: string
  workingHours: WorkingHours[]
  reminders: ClinicReminders
  /** Whether the waiting-room screen link is on. */
  queueDisplay: boolean
  /** Extra tools switched on for the clinic's specialty. */
  specialtyTools: SpecialtyTool[]
  /** The signed-in member's role in this clinic (current clinic only). */
  myRole?: string
  /** What the signed-in member may do here (see backend/src/constants/permissions.js). */
  myPermissions?: string[]
}

export type ClinicReminders = {
  enabled: boolean
  hoursBefore: number
  cancellationEmail: boolean
}

export type ClinicProfileValues = {
  name: string
  nameAr: string
  phone: string
  email: string
  address: string
  city: string
  country: string
  timezone: string
  description: string
}
