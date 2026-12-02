export const measureIds = ['phq9', 'gad7'] as const
export type MeasureId = (typeof measureIds)[number]

export type MeasureSeverity = 'minimal' | 'mild' | 'moderate' | 'moderately-severe' | 'severe'

type MeasureDefinition = {
  items: number
  maxScore: number
  /** [lowest score of the band, band] */
  bands: Array<[number, MeasureSeverity]>
  /** 1-based item about self-harm, if any. */
  safetyItem: number | null
}

// Must match backend/src/modules/measures/measure-definitions.js.
export const measureDefinitions: Record<MeasureId, MeasureDefinition> = {
  phq9: {
    items: 9,
    maxScore: 27,
    bands: [[0, 'minimal'], [5, 'mild'], [10, 'moderate'], [15, 'moderately-severe'], [20, 'severe']],
    safetyItem: 9,
  },
  gad7: {
    items: 7,
    maxScore: 21,
    bands: [[0, 'minimal'], [5, 'mild'], [10, 'moderate'], [15, 'severe']],
    safetyItem: null,
  },
}

export function scoreAnswers(measure: MeasureId, answers: number[]) {
  const score = answers.reduce((sum, value) => sum + Math.max(value, 0), 0)
  const severity = measureDefinitions[measure].bands.filter(([from]) => score >= from).at(-1)?.[1] ?? 'minimal'
  return { score, severity }
}

/** One slot per item; -1 means not answered yet. */
export function emptyAnswers(measure: MeasureId) {
  return Array.from({ length: measureDefinitions[measure].items }, () => -1)
}

export type MeasureResponse = {
  id: string
  patientId: string
  measure: MeasureId
  answers: number[]
  score: number
  severity: MeasureSeverity
  safetyAnswer: number
  takenOn: string
  source: 'clinician' | 'patient'
  recordedByName: string
  notes: string
}

export type MeasureRequestStatus = 'open' | 'completed' | 'expired' | 'cancelled'

export type MeasureRequest = {
  id: string
  patientId: string
  measures: MeasureId[]
  expiresAt: string
  createdByName: string
  createdAt: string
  completedAt: string | null
  status: MeasureRequestStatus
  /** Only returned when the link is created. */
  token?: string
}

export type MeasureFormValues = {
  patientId: string
  measure: MeasureId
  answers: number[]
  takenOn: string
  notes: string
}

export type PublicMeasureRequest = {
  measures: MeasureId[]
  status: MeasureRequestStatus
  clinic: { name: string; phone: string }
}

export function measureLink(token: string) {
  return `${window.location.origin}/q/${token}`
}
