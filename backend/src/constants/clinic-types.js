import { CLINIC_ROLE, DEPARTMENT } from './roles.js'

export const CLINIC_TYPE = {
  GENERAL: 'general',
  MENTAL_HEALTH: 'mental-health',
}

export const CLINIC_TYPES = Object.values(CLINIC_TYPE)

export const CLINIC_FEATURE = {
  TREATMENT_PLANS: 'treatment-plans',
  PRESCRIPTIONS: 'prescriptions',
  PACKAGES: 'packages',
}

export const CLINIC_TYPE_PROFILES = {
  [CLINIC_TYPE.GENERAL]: {
    departments: [DEPARTMENT.GENERAL],
    clinicianRoles: [CLINIC_ROLE.DOCTOR],
    recordTypes: ['general'],
    features: [CLINIC_FEATURE.PRESCRIPTIONS, CLINIC_FEATURE.PACKAGES],
  },
  [CLINIC_TYPE.MENTAL_HEALTH]: {
    departments: [DEPARTMENT.PSYCHIATRY, DEPARTMENT.THERAPY],
    clinicianRoles: [CLINIC_ROLE.PSYCHIATRIST, CLINIC_ROLE.THERAPIST],
    recordTypes: ['psychiatric-assessment', 'psychiatric-follow-up', 'therapy-session', 'general'],
    features: [CLINIC_FEATURE.TREATMENT_PLANS, CLINIC_FEATURE.PRESCRIPTIONS, CLINIC_FEATURE.PACKAGES],
  },
}

export function clinicProfile(type) {
  return CLINIC_TYPE_PROFILES[type] || CLINIC_TYPE_PROFILES[CLINIC_TYPE.MENTAL_HEALTH]
}
