export const CLINIC_ROLES = ['owner', 'admin', 'doctor', 'psychiatrist', 'therapist', 'receptionist', 'accountant']

export const CLINIC_ROLE = {
  OWNER: 'owner',
  ADMIN: 'admin',
  DOCTOR: 'doctor',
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
  // The patient is at the clinic, waiting to go in.
  ARRIVED: 'arrived',
  // The clinician has started the session.
  IN_SESSION: 'in-session',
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

export const DEPARTMENT = {
  GENERAL: 'general',
  PSYCHIATRY: 'psychiatry',
  THERAPY: 'therapy',
}

export const DEPARTMENTS = Object.values(DEPARTMENT)

// Which clinician role works in which department.
export const DEPARTMENT_CLINICIAN_ROLE = {
  [DEPARTMENT.GENERAL]: CLINIC_ROLE.DOCTOR,
  [DEPARTMENT.PSYCHIATRY]: CLINIC_ROLE.PSYCHIATRIST,
  [DEPARTMENT.THERAPY]: CLINIC_ROLE.THERAPIST,
}

export const CLINICIAN_ROLES = [CLINIC_ROLE.DOCTOR, CLINIC_ROLE.PSYCHIATRIST, CLINIC_ROLE.THERAPIST]

export const STAFF_MANAGE_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN]
export const CLINICAL_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, ...CLINICIAN_ROLES, CLINIC_ROLE.RECEPTIONIST]
export const MEDICAL_RECORD_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, ...CLINICIAN_ROLES]
export const BILLING_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, CLINIC_ROLE.ACCOUNTANT, CLINIC_ROLE.RECEPTIONIST]
/** Who sees the clinic's revenue figures. Receptionists take payments but do not see totals. */
export const FINANCE_REPORT_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, CLINIC_ROLE.ACCOUNTANT]

/** Money is kept in pounds; online sessions for patients abroad can be priced in dollars, kept apart. */
export const CURRENCIES = ['EGP', 'USD']

/** How a payment was made. InstaPay and mobile wallets (e.g. Vodafone Cash) are common in Egypt. */
export const PAYMENT_METHODS = ['cash', 'card', 'transfer', 'instapay', 'wallet']
/** Invoice payments can also come from the patient's prepaid balance. */
export const PAYMENT_SOURCES = [...PAYMENT_METHODS, 'balance', 'contract']
/** What staff can record as the patient paying; 'contract' is only ever the insurer or company settling a claim. */
export const PATIENT_PAYMENT_SOURCES = [...PAYMENT_METHODS, 'balance']

export const APPOINTMENT_MODE = {
  IN_PERSON: 'in-person',
  ONLINE: 'online',
}

// What kind of visit it is, so the clinician knows who is new: a first visit,
// a follow-up, or a treatment session.
export const VISIT_TYPES = ['first', 'follow-up', 'session', 'test']

// How often a recurring series repeats, in days.
export const REPEAT_INTERVAL_DAYS = {
  week: 7,
  '2weeks': 14,
}
