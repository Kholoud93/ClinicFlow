export const recordTypes = ['psychiatric-assessment', 'psychiatric-follow-up', 'therapy-session', 'general'] as const
export type RecordType = (typeof recordTypes)[number]

export const psychiatricRecordTypes: RecordType[] = ['psychiatric-assessment', 'psychiatric-follow-up']

export const riskLevels = ['none', 'low', 'moderate', 'high'] as const
export type RiskLevel = (typeof riskLevels)[number]

export const mentalStatusFields = [
  'appearance',
  'behavior',
  'speech',
  'mood',
  'affect',
  'thoughtProcess',
  'thoughtContent',
  'perception',
  'cognition',
  'insight',
  'judgment',
] as const
export type MentalStatusField = (typeof mentalStatusFields)[number]
export type MentalStatus = Record<MentalStatusField, string>

/** Physical illnesses asked about in a psychiatric assessment (matches the server). */
export const organicHistoryFields = [
  'hypertension',
  'diabetes',
  'hypothyroidism',
  'hyperthyroidism',
  'liver',
  'kidney',
  'cardiac',
  'epilepsy',
  'headInjury',
  'other',
] as const
export type OrganicHistoryField = (typeof organicHistoryFields)[number]
export type OrganicHistory = Record<OrganicHistoryField, string>

export function emptyOrganicHistory(): OrganicHistory {
  return Object.fromEntries(organicHistoryFields.map((field) => [field, ''])) as OrganicHistory
}

export type RiskAssessment = {
  suicide: RiskLevel
  selfHarm: RiskLevel
  harmToOthers: RiskLevel
  notes: string
}

export type TherapySession = {
  modality: string
  interventions: string
  response: string
  homework: string
}

export type RecordStatus = 'draft' | 'signed'

export type RecordAddendum = {
  id: string
  text: string
  authorUserId: string
  authorName: string
  createdAt: string
}

// What the signed-in user may do with a note (decided by the server).
export type RecordPermissions = {
  canEdit: boolean
  canDelete: boolean
  canSign: boolean
  canAddAddendum: boolean
}

export type MedicalRecord = {
  id: string
  clinicId: string
  patientId: string
  /** Sent with the clinic's notes list, so a page of notes needs no patient list. */
  patientName: string
  doctorId: string
  appointmentId: string | null
  type: RecordType
  date: string
  reasonKey: string
  reason: string
  complaintInformant: string
  historyOfPresentIllness: string
  organicHistory: OrganicHistory
  differentialDiagnosis: string
  mentalStatus: MentalStatus
  risk: RiskAssessment
  session: TherapySession
  patientPackageId: string | null
  diagnosisKey: string
  diagnosis: string
  diagnosisCode: string
  notesKey: string
  notes: string
  /** Only present for the note's author. */
  privateNotes: string | null
  hasPrivateNotes: boolean
  treatment: string
  authorUserId: string | null
  status: RecordStatus
  signedAt: string | null
  addenda: RecordAddendum[]
  permissions: RecordPermissions
}

export type MedicalRecordFormValues = {
  patientId: string
  doctorId: string
  type: RecordType
  date: string
  reason: string
  complaintInformant: string
  historyOfPresentIllness: string
  organicHistory: OrganicHistory
  differentialDiagnosis: string
  mentalStatus: MentalStatus
  risk: RiskAssessment
  session: TherapySession
  patientPackageId: string
  diagnosis: string
  diagnosisCode: string
  notes: string
  privateNotes: string
  treatment: string
}

export function emptyMentalStatus(): MentalStatus {
  return Object.fromEntries(mentalStatusFields.map((field) => [field, ''])) as MentalStatus
}

export function emptyRisk(): RiskAssessment {
  return { suicide: 'none', selfHarm: 'none', harmToOthers: 'none', notes: '' }
}

export function emptySession(): TherapySession {
  return { modality: '', interventions: '', response: '', homework: '' }
}

export function highestRisk(risk: RiskAssessment): RiskLevel {
  return [risk.suicide, risk.selfHarm, risk.harmToOthers].reduce<RiskLevel>(
    (highest, level) => (riskLevels.indexOf(level) > riskLevels.indexOf(highest) ? level : highest),
    'none',
  )
}

/** One note from another system's export, as raw text. */
export type RecordImportRow = {
  line: number
  fileNumber?: string
  phone?: string
  patientName?: string
  date?: string
  author?: string
  text?: string
}

/** Which clinician an author name in the file stands for (null: not imported). */
export type RecordImportAuthor = { name: string; doctorId: string | null }

export type RecordImportRowResult = {
  line: number
  status: 'ready' | 'created' | 'duplicate' | 'empty' | 'no-patient' | 'shared-phone' | 'no-author' | 'not-yours'
  patientName: string
  fileNumber: number | null
  date: string
  author: string
}

export type RecordImportResult = {
  dryRun: boolean
  total: number
  ready: number
  created: number
  duplicates: number
  skipped: number
  authors: Array<RecordImportAuthor & { count: number }>
  rows: RecordImportRowResult[]
}

/** An upcoming booking from another system (a Dentolize backup's appointments.csv). */
export type AppointmentImportRow = {
  line: number
  sourceId?: string
  fileNumber?: string
  phone?: string
  patientName?: string
  doctor?: string
  date: string
  startTime: string
  minutes?: number | null
  status?: 'pending' | 'confirmed'
}

/** Which clinician and service a clinician name in the file is booked under. */
export type AppointmentImportDoctor = { name: string; doctorId: string | null; serviceId?: string | null }

export type AppointmentImportResult = {
  dryRun: boolean
  total: number
  ready: number
  created: number
  duplicates: number
  skipped: number
  doctors: Array<AppointmentImportDoctor & { count: number }>
  rows: Array<{
    line: number
    status: 'ready' | 'created' | 'duplicate' | 'past' | 'no-patient' | 'shared-phone' | 'no-doctor' | 'no-service' | 'conflict' | 'day-off' | 'closed' | 'busy'
    patientName: string
    fileNumber: number | null
    date: string
    startTime: string
    doctor: string
  }>
}
