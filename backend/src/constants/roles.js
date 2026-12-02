export const CLINIC_ROLES = ['owner', 'admin', 'psychiatrist', 'therapist', 'receptionist', 'accountant']

export const CLINIC_ROLE = {
  OWNER: 'owner',
  ADMIN: 'admin',
  PSYCHIATRIST: 'psychiatrist',
  THERAPIST: 'therapist',
  RECEPTIONIST: 'receptionist',
  ACCOUNTANT: 'accountant',
}

export const MEMBERSHIP_STATUS = {
  ACTIVE: 'active',
  INVITED: 'invited',
  SUSPENDED: 'suspended',
}

export const ACCOUNT_STATUS = {
  ACTIVE: 'active',
  DISABLED: 'disabled',
}

export const CLINIC_STATUS = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  TRIAL: 'trial',
}

export const APPOINTMENT_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW: 'no-show',
}

export const BOOKING_SOURCE = {
  ONLINE: 'online',
  RECEPTION: 'reception',
}

export const INVOICE_STATUS = {
  DRAFT: 'draft',
  OPEN: 'open',
  PARTIAL: 'partial',
  PAID: 'paid',
  VOID: 'void',
}

// The clinic has two fixed departments. Every specialty, service, clinician
// and appointment belongs to exactly one of them.
export const DEPARTMENT = {
  PSYCHIATRY: 'psychiatry',
  THERAPY: 'therapy',
}

export const DEPARTMENTS = Object.values(DEPARTMENT)

// Which clinician role works in which department.
export const DEPARTMENT_CLINICIAN_ROLE = {
  [DEPARTMENT.PSYCHIATRY]: 'psychiatrist',
  [DEPARTMENT.THERAPY]: 'therapist',
}

export const CLINICIAN_ROLES = [CLINIC_ROLE.PSYCHIATRIST, CLINIC_ROLE.THERAPIST]

export const STAFF_MANAGE_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN]
export const CLINICAL_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, ...CLINICIAN_ROLES, CLINIC_ROLE.RECEPTIONIST]
export const MEDICAL_RECORD_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, ...CLINICIAN_ROLES]
export const BILLING_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, CLINIC_ROLE.ACCOUNTANT, CLINIC_ROLE.RECEPTIONIST]
