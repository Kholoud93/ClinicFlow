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
  clinicId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  role: StaffRole
  status: StaffStatus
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
