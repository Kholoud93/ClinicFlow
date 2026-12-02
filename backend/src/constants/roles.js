export const CLINIC_ROLES = ['owner', 'admin', 'doctor', 'receptionist', 'accountant']

export const CLINIC_ROLE = {
  OWNER: 'owner',
  ADMIN: 'admin',
  DOCTOR: 'doctor',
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

export const STAFF_MANAGE_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN]
export const CLINICAL_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, CLINIC_ROLE.DOCTOR, CLINIC_ROLE.RECEPTIONIST]
export const MEDICAL_RECORD_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, CLINIC_ROLE.DOCTOR]
export const BILLING_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, CLINIC_ROLE.ACCOUNTANT, CLINIC_ROLE.RECEPTIONIST]
