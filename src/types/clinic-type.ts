import type { Department } from './department.types.ts'
import type { RecordType } from './record.types.ts'
import type { StaffRole } from './staff.types.ts'

export const clinicTypes = ['general', 'mental-health'] as const

export type ClinicType = (typeof clinicTypes)[number]

/** `mental-health-care`: risk flags and outcome measures (PHQ-9, GAD-7) on the patient file. */
export type ClinicFeature = 'treatment-plans' | 'prescriptions' | 'packages' | 'mental-health-care'

type ClinicTypeProfile = {
  departments: Department[]
  clinicianRoles: Array<'doctor' | 'psychiatrist' | 'therapist'>
  recordTypes: RecordType[]
  features: ClinicFeature[]
}

export const clinicTypeProfiles: Record<ClinicType, ClinicTypeProfile> = {
  general: {
    departments: ['general'],
    clinicianRoles: ['doctor'],
    recordTypes: ['general'],
    features: ['prescriptions', 'packages'],
  },
  'mental-health': {
    departments: ['psychiatry', 'therapy'],
    clinicianRoles: ['psychiatrist', 'therapist'],
    recordTypes: ['psychiatric-assessment', 'psychiatric-follow-up', 'therapy-session', 'general'],
    features: ['treatment-plans', 'prescriptions', 'packages', 'mental-health-care'],
  },
}

export function isClinicType(value: unknown): value is ClinicType {
  return value === 'general' || value === 'mental-health'
}

export function clinicTypeProfile(type?: ClinicType): ClinicTypeProfile {
  if (type === 'general') return clinicTypeProfiles.general
  return clinicTypeProfiles['mental-health']
}

export function staffRolesFor(type?: ClinicType): StaffRole[] {
  return ['clinic-admin', ...clinicTypeProfile(type).clinicianRoles, 'receptionist', 'accountant']
}
