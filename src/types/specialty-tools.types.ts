/** Extra tools a clinic can switch on for its specialty. */
export const specialtyTools = ['dental', 'photos', 'growth'] as const
export type SpecialtyTool = (typeof specialtyTools)[number]

export const toothStatuses = ['caries', 'filled', 'crown', 'root-canal', 'implant', 'bridge', 'missing', 'extract'] as const
export type ToothStatus = (typeof toothStatuses)[number]

/** A tooth that isn't healthy, by its FDI number (11–48, baby teeth 51–85). */
export type ToothEntry = {
  tooth: number
  status: ToothStatus | ''
  note: string
  updatedByName: string
  updatedAt: string
}

export const photoStages = ['before', 'progress', 'after'] as const
export type PhotoStage = (typeof photoStages)[number]

export type ClinicalPhoto = {
  id: string
  patientId: string
  area: string
  stage: PhotoStage
  takenOn: string
  notes: string
  size: number
  addedByName: string
  createdAt: string
}

export type PhotoUpload = {
  patientId: string
  area: string
  stage: PhotoStage
  takenOn: string
  notes: string
  image: Blob
}

export type GrowthEntry = {
  id: string
  patientId: string
  takenOn: string
  ageMonths: number | null
  weightKg: number | null
  heightCm: number | null
  headCm: number | null
  bmi: number | null
  notes: string
  recordedByName: string
}

export const growthMetrics = ['weightKg', 'heightCm', 'headCm', 'bmi'] as const
export type GrowthMetric = (typeof growthMetrics)[number]

export type GrowthRecord = {
  dateOfBirth: string
  gender: '' | 'female' | 'male'
  entries: GrowthEntry[]
}

export type GrowthFormValues = {
  patientId: string
  takenOn: string
  weightKg: number | null
  heightCm: number | null
  headCm: number | null
  notes: string
}
