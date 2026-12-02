import type { StaffRole } from '../../types/staff.types.ts'

export const permissionKeys = ['patients', 'appointments', 'records', 'billing', 'staff', 'settings'] as const

export const rolePermissions: Record<StaffRole, Record<(typeof permissionKeys)[number], 'view' | 'manage' | 'none'>> = {
  'clinic-admin': { patients: 'manage', appointments: 'manage', records: 'manage', billing: 'manage', staff: 'manage', settings: 'manage' },
  doctor: { patients: 'view', appointments: 'manage', records: 'manage', billing: 'none', staff: 'none', settings: 'none' },
  psychiatrist: { patients: 'view', appointments: 'manage', records: 'manage', billing: 'none', staff: 'none', settings: 'none' },
  therapist: { patients: 'view', appointments: 'manage', records: 'manage', billing: 'none', staff: 'none', settings: 'none' },
  receptionist: { patients: 'manage', appointments: 'manage', records: 'none', billing: 'manage', staff: 'none', settings: 'none' },
  accountant: { patients: 'view', appointments: 'view', records: 'none', billing: 'manage', staff: 'none', settings: 'none' },
}

export const staffRoles: StaffRole[] = ['clinic-admin', 'doctor', 'psychiatrist', 'therapist', 'receptionist', 'accountant']
