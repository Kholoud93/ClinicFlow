import { CLINIC_ROLE } from './roles.js'

/**
 * What a clinic role may do outside clinical notes. Each clinic can change
 * these per role from the staff page; the owner always has all of them.
 *
 * Clinical notes, prescriptions, treatment plans and questionnaires are not
 * in this list on purpose: only clinicians (and owners/admins) can ever open
 * them. Managing staff and permissions also stays with owners and admins,
 * since anyone who can add staff could otherwise give themselves any role.
 */
export const PERMISSIONS = [
  'patients.view',
  'patients.edit',
  'patients.delete',
  // Bring patient lists and notes in from another system, and take them out.
  'patients.import',
  'appointments.view',
  'appointments.edit',
  'appointments.delete',
  'billing.view',
  'billing.edit',
  'billing.refund',
  'finance.view',
  // Add or change expenses and clinicians' pay shares.
  'finance.edit',
  'catalog.edit',
  'settings.edit',
  'audit.view',
]

/** Some permissions only make sense with another, e.g. editing patients needs seeing them. */
export const PERMISSION_REQUIRES = {
  'patients.edit': 'patients.view',
  'patients.delete': 'patients.view',
  'patients.import': 'patients.view',
  'appointments.edit': 'appointments.view',
  'appointments.delete': 'appointments.view',
  'billing.edit': 'billing.view',
  'billing.refund': 'billing.view',
  'finance.edit': 'finance.view',
}

const { OWNER, ADMIN, DOCTOR, PSYCHIATRIST, THERAPIST, RECEPTIONIST, ACCOUNTANT } = CLINIC_ROLE

const clinician = ['patients.view', 'patients.edit', 'patients.import', 'appointments.view', 'appointments.edit']

/** The access each role had before clinics could change it. */
export const DEFAULT_ROLE_PERMISSIONS = {
  [OWNER]: [...PERMISSIONS],
  [ADMIN]: [...PERMISSIONS],
  [DOCTOR]: clinician,
  [PSYCHIATRIST]: clinician,
  [THERAPIST]: clinician,
  [RECEPTIONIST]: [
    'patients.view',
    'patients.edit',
    'appointments.view',
    'appointments.edit',
    'appointments.delete',
    'billing.view',
    'billing.edit',
  ],
  [ACCOUNTANT]: ['billing.view', 'billing.edit', 'billing.refund', 'finance.view', 'finance.edit'],
}

/** Roles whose permissions a clinic can change. The owner's and admin's never change: they have everything. */
export const EDITABLE_ROLES = [DOCTOR, PSYCHIATRIST, THERAPIST, RECEPTIONIST, ACCOUNTANT]

/** Keeps known keys and adds what each one depends on. */
export function normalizePermissions(list) {
  const set = new Set(list.filter((item) => PERMISSIONS.includes(item)))
  for (const item of [...set]) {
    if (PERMISSION_REQUIRES[item]) set.add(PERMISSION_REQUIRES[item])
  }
  return PERMISSIONS.filter((item) => set.has(item))
}

/** The permissions a member with this role has in this clinic. */
export function permissionsFor(clinic, role) {
  if (role === OWNER || role === ADMIN) return [...PERMISSIONS]
  const custom = clinic?.rolePermissions?.get ? clinic.rolePermissions.get(role) : clinic?.rolePermissions?.[role]
  return custom ? normalizePermissions(custom) : [...(DEFAULT_ROLE_PERMISSIONS[role] ?? [])]
}
