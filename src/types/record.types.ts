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

export type MedicalRecord = {
  id: string
  clinicId: string
  patientId: string
  doctorId: string
  appointmentId: string | null
  type: RecordType
  date: string
  reasonKey: string
  reason: string
  historyOfPresentIllness: string
  mentalStatus: MentalStatus
  risk: RiskAssessment
  session: TherapySession
  patientPackageId: string | null
  diagnosisKey: string
  diagnosis: string
  diagnosisCode: string
  notesKey: string
  notes: string
  treatment: string
}

export type MedicalRecordFormValues = {
  patientId: string
  doctorId: string
  type: RecordType
  date: string
  reason: string
  historyOfPresentIllness: string
  mentalStatus: MentalStatus
  risk: RiskAssessment
  session: TherapySession
  patientPackageId: string
  diagnosis: string
  diagnosisCode: string
  notes: string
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
