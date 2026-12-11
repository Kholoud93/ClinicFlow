/** Extra tools a clinic can switch on for its specialty. */
export const specialtyTools = ['dental', 'photos', 'growth', 'vitals', 'pregnancy', 'surgery', 'body', 'eye', 'laser', 'physio'] as const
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

/** Tools whose records are generic entries: one shape per tool and kind. */
export type EntryTool = 'growth' | 'vitals' | 'pregnancy' | 'surgery' | 'body' | 'eye' | 'laser' | 'physio'

export type ToolEntry<T = Record<string, unknown>> = {
  id: string
  patientId: string
  tool: EntryTool
  kind: string
  takenOn: string
  parentId: string | null
  data: T
  recordedByName: string
  updatedByName: string
  createdAt: string
  updatedAt: string
}

export type NewToolEntry = {
  tool: EntryTool
  kind: string
  patientId: string
  takenOn: string
  parentId?: string
  data: Record<string, unknown>
}

export type VitalsReading = {
  systolic: number | null
  diastolic: number | null
  pulse: number | null
  sugarFasting: number | null
  sugarRandom: number | null
  hba1c: number | null
  cholesterol: number | null
  ldl: number | null
  hdl: number | null
  triglycerides: number | null
  weightKg: number | null
  heightCm: number | null
  waistCm: number | null
  creatinine: number | null
  urea: number | null
  uricAcid: number | null
  alt: number | null
  ast: number | null
  tsh: number | null
  hemoglobin: number | null
  notes: string
}

export type Pregnancy = {
  lmp: string
  gravida: number | null
  para: number | null
  abortions: number | null
  cesareans: number | null
  bloodGroup: string
  status: 'ongoing' | 'delivered' | 'ended'
  outcomeOn: string
  outcomeNote: string
  doneMilestones: string[]
  notes: string
}

export type PregnancyVisit = {
  weightKg: number | null
  systolic: number | null
  diastolic: number | null
  fetalHeartRate: number | null
  fundalHeightCm: number | null
  efwGrams: number | null
  bpdMm?: number | null
  hcMm?: number | null
  acMm?: number | null
  flMm?: number | null
  afiCm?: number | null
  presentation: '' | 'cephalic' | 'breech' | 'transverse'
  ultrasound: string
  notes: string
}

/** Gynecology outside pregnancy (pregnancy tool): the menstrual cycle at a visit. */
export type GynCycle = {
  lmp: string
  cycleDays: number | null
  periodDays: number | null
  pattern: '' | 'regular' | 'irregular' | 'amenorrhea' | 'menopause'
  flow: '' | 'light' | 'normal' | 'heavy'
  painful: boolean
  notes: string
}

export const contraceptionMethods = ['iud-copper', 'iud-hormonal', 'implant', 'injection', 'pills', 'other'] as const
export type ContraceptionMethod = (typeof contraceptionMethods)[number]

/** A contraception method started on takenOn, with the date it should be changed or renewed. */
export type Contraception = {
  method: ContraceptionMethod
  changeOn: string
  removedOn: string
  notes: string
}

/** A Pap smear done on takenOn, its result and when to repeat it. */
export type PapSmear = {
  result: '' | 'normal' | 'ascus' | 'lsil' | 'hsil' | 'other'
  hpv: '' | 'negative' | 'positive'
  nextOn: string
  notes: string
}

export const surgeryChecks = ['labs', 'fasting', 'consent', 'anesthesia', 'admission'] as const
export type SurgeryCheck = (typeof surgeryChecks)[number]

export type Operation = {
  name: string
  hospital: string
  time: string
  cost: number | null
  deposit: number | null
  checklist: Record<SurgeryCheck, boolean>
  status: 'planned' | 'done' | 'cancelled'
  stitchesOn: string
  stitchesRemoved: boolean
  postOpNotes: string
  notes: string
}

export type BodyMark = { view: 'front' | 'back'; x: number; y: number; label: string; note: string }
export type Cast = { area: string; type: 'cast' | 'splint'; removeOn: string; removedOn: string; notes: string }

export type Lens = { sph: number | null; cyl: number | null; axis: number | null; add: number | null }
export type EyeExam = {
  vaRight: string
  vaLeft: string
  iopRight: number | null
  iopLeft: number | null
  right: Lens
  left: Lens
  pd: number | null
  notes: string
}

export type LaserSession = {
  device: string
  area: string
  fluence: number | null
  spotMm: number | null
  pulseMs: number | null
  pulses: number | null
  skinType: '' | 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI'
  reaction: string
  notes: string
}

export type PhysioSession = {
  painScore: number | null
  joint: string
  movement: string
  rangeDeg: number | null
  exercises: string
  notes: string
}

/** Something the front desk should call a patient about this week. */
export type ToolDueItem = {
  id: string
  type: 'cast' | 'stitches' | 'surgery' | 'milestone' | 'edd' | 'contraception' | 'pap'
  date: string
  label: string
  time: string
  hospital: string
  patient: { id: string; name: string; phone: string; fileNumber: number | null }
}

/** A vaccine dose given to a child (growth tool): a schedule code, or an extra vaccine's name. */
export type VaccineDose = {
  vaccine: string
  extra: boolean
  batch: string
  notes: string
}
