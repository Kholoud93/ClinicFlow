export type AiAssistantStatus = {
  /** The server has a key for the AI service. */
  available: boolean
  /** The clinic owner switched the assistant on. */
  enabled: boolean
  month: string
  used: number
  limit: number
}

export type DraftMedication = {
  drugName: string
  strength: string
  dose: string
  frequency: string
  duration: string
  instructions: string
}

/** A visit note drafted from the doctor's dictation, for the doctor to review. */
export type VisitNoteDraft = {
  chiefComplaint: string
  history: string
  examination: string
  diagnosis: string
  diagnosisCode: string
  plan: string
  medications: DraftMedication[]
  followUp: string
  toCheck: string[]
}
