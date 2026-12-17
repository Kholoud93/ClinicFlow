export type PatientStatus = 'active' | 'inactive'
export type PatientGender = 'female' | 'male'

export const riskFlagLevels = ['none', 'low', 'moderate', 'high'] as const
export type RiskFlagLevel = (typeof riskFlagLevels)[number]

export const specialDiscountKinds = ['vip', 'colleague', 'other'] as const
export type SpecialDiscountKind = (typeof specialDiscountKinds)[number]

/** A standing discount the owner gives a patient; kind '' = none. */
export type SpecialDiscount = {
  kind: SpecialDiscountKind | ''
  type: 'percent' | 'fixed'
  value: number
  note: string
  updatedAt: string | null
  updatedByName: string
}

export const consentTypes = ['treatment', 'privacy', 'telehealth'] as const
export type ConsentType = (typeof consentTypes)[number]

export const referralSources = ['self', 'family', 'friend', 'physician', 'other-clinic', 'online', 'other'] as const
export type ReferralSource = (typeof referralSources)[number]

export const patientTitles = ['mr', 'mrs', 'ms', 'dr', 'eng'] as const
export type PatientTitle = (typeof patientTitles)[number]

export const maritalStatuses = ['single', 'engaged', 'married', 'divorced', 'widowed'] as const
export type MaritalStatus = (typeof maritalStatuses)[number]

/** Extra file details shared by the patient and its form. */
export type PatientDetailsFields = {
  title: PatientTitle | ''
  secondPhone: string
  nationality: string
  maritalStatus: MaritalStatus | ''
  occupation: string
  /** Drug allergies as written by the clinic (e.g. «بنسلين، سلفا»); '' = none known. */
  allergies: string
  primaryDoctorId: string
  /** The specialist (therapist) following the case alongside the doctor. */
  primaryTherapistId: string
  tags: string[]
  insuranceCompany: string
  insuranceNumber: string
  /** The clinic contract (insurer, company, syndicate) the patient comes through; '' = pays cash. */
  contractId: string
  referralDetails: string
  referredByPatientId: string
}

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

export type Patient = PatientDetailsFields & {
  id: string
  clinicId: string
  /** The clinic's own file number; null on old patients until numbering starts. */
  fileNumber: number | null
  firstName: string
  lastName: string
  email: string
  phone: string
  /** Empty on imported patients until staff complete the file. */
  dateOfBirth: string
  gender: PatientGender | ''
  status: PatientStatus
  /** Taken off the lists by an owner or admin; kept so old visits keep the name. */
  deleted?: boolean
  notesKey: string
  notes: string
  address: string
  nationalId: string
  emergencyContact: EmergencyContact
  referralSource: ReferralSource | ''
  consents: PatientConsent[]
  riskFlag: RiskFlag
  specialDiscount: SpecialDiscount
  createdAt: string
}


export type PatientFormValues = PatientDetailsFields & {
  firstName: string
  lastName: string
  email: string
  phone: string
  dateOfBirth: string
  gender: PatientGender | ''
  status: PatientStatus
  notes: string
  address: string
  nationalId: string
  emergencyContact: EmergencyContact
  referralSource: ReferralSource | ''
  /** Only when adding a patient, and only the owner: a VIP, colleague or other standing discount. */
  specialDiscount?: Pick<SpecialDiscount, 'kind' | 'type' | 'value' | 'note'>
}

/** Birth date or gender missing, usually on a patient imported from another system. */
export function isIncomplete(patient: Pick<Patient, 'dateOfBirth' | 'gender'>) {
  return !patient.dateOfBirth || !patient.gender
}

export const patientImportFields = [
  'firstName',
  'lastName',
  'fullName',
  'phone',
  'email',
  'dateOfBirth',
  'gender',
  'address',
  'nationalId',
  'notes',
  'emergencyName',
  'emergencyPhone',
  'fileNumber',
  'secondPhone',
  'title',
  'maritalStatus',
  'occupation',
  'nationality',
  'insuranceCompany',
  'insuranceNumber',
  'referralSource',
  'referralDetails',
  'emergencyLastName',
  'emergencyRelation',
  'inactive',
  'doctorName',
] as const

export type PatientImportField = (typeof patientImportFields)[number]

/** One spreadsheet row, as raw text, with its line number in the file. */
export type PatientImportRow = { line: number } & Partial<Record<PatientImportField, string>>

export type PatientImportRowResult = {
  line: number
  status: 'ready' | 'created' | 'duplicate' | 'invalid'
  duplicateOf: '' | 'existing' | 'file'
  errors: ('name' | 'phone')[]
  warnings: ('email' | 'dateOfBirth' | 'gender' | 'incomplete' | 'fileNumber' | 'fileNumberTaken' | 'doctor')[]
  firstName: string
  lastName: string
  phone: string
  dateOfBirth: string
  gender: PatientGender | ''
}

export type PatientImportResult = {
  dryRun: boolean
  total: number
  ready: number
  created: number
  duplicates: number
  invalid: number
  incomplete: number
  rows: PatientImportRowResult[]
}
