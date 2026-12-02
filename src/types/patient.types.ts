export type PatientStatus = 'active' | 'inactive'
export type PatientGender = 'female' | 'male'

export const riskFlagLevels = ['none', 'low', 'moderate', 'high'] as const
export type RiskFlagLevel = (typeof riskFlagLevels)[number]

export const consentTypes = ['treatment', 'privacy', 'telehealth'] as const
export type ConsentType = (typeof consentTypes)[number]

export const referralSources = ['self', 'family', 'physician', 'other-clinic', 'online', 'other'] as const
export type ReferralSource = (typeof referralSources)[number]

export type EmergencyContact = {
  name: string
  relationship: string
  phone: string
}

export type PatientConsent = {
  id: string
  type: ConsentType
  givenOn: string
  recordedByName: string
  recordedAt: string
  withdrawnAt: string | null
  withdrawnByName: string
}

export type RiskFlag = {
  level: RiskFlagLevel
  source: '' | 'note' | 'manual' | 'measure'
  sourceDate: string
  updatedAt: string | null
  /** Only sent to clinical staff. */
  note?: string
  updatedByName?: string
  sourceRecordId?: string | null
}

export type Patient = {
  id: string
  clinicId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  dateOfBirth: string
  gender: PatientGender
  status: PatientStatus
  notesKey: string
  notes: string
  address: string
  nationalId: string
  emergencyContact: EmergencyContact
  referralSource: ReferralSource | ''
  consents: PatientConsent[]
  riskFlag: RiskFlag
  createdAt: string
}

/** The latest consent of this type that has not been withdrawn. */
export function activeConsent(patient: Pick<Patient, 'consents'>, type: ConsentType) {
  return [...patient.consents].reverse().find((item) => item.type === type && !item.withdrawnAt)
}

export function isFlagged(patient: Pick<Patient, 'riskFlag'> | undefined) {
  return patient?.riskFlag.level === 'moderate' || patient?.riskFlag.level === 'high'
}

export type PatientFormValues = {
  firstName: string
  lastName: string
  email: string
  phone: string
  dateOfBirth: string
  gender: PatientGender
  status: PatientStatus
  notes: string
  address: string
  nationalId: string
  emergencyContact: EmergencyContact
  referralSource: ReferralSource | ''
}
