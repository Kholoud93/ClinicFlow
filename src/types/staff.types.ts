export type StaffRole =
  | 'clinic-admin'
  | 'doctor'
  | 'psychiatrist'
  | 'therapist'
  | 'receptionist'
  | 'accountant'

export type StaffStatus = 'active' | 'invited'

export type StaffMember = {
  id: string
  /** The person's account; finance rows name staff by it. */
  userId?: string
  clinicId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  role: StaffRole
  /** The clinic's owner: shown as such, and their role and status never change. */
  isOwner?: boolean
  status: StaffStatus
  /** Added from an account that already existed: waits for that person to accept. */
  awaitingAcceptance?: boolean
}

export type StaffFormValues = {
  firstName: string
  lastName: string
  email: string
  phone: string
  role: StaffRole
  status: StaffStatus
  /** Temporary password for a new account. */
  password?: string
}

/** One role's row in the clinic's permission settings (server role names, e.g. 'admin'). */
export type RolePermissionRow = {
  role: string
  permissions: string[]
  defaults: string[]
  custom: boolean
}

export type RolePermissionTable = {
  permissions: string[]
  roles: RolePermissionRow[]
}
