import { z } from 'zod'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const text = (max = 500) => z.string().trim().max(max).optional().default('')
const num = (min, max) => z.number().min(min).max(max).nullable().optional().default(null)
const int = (min, max) => z.number().int().min(min).max(max).nullable().optional().default(null)

/** At least one of the listed fields carries a value. */
function anyOf(keys, message) {
  return (value, ctx) => {
    if (!keys.some((key) => value[key] != null && value[key] !== '')) {
      ctx.addIssue({ code: 'custom', message, path: [] })
    }
  }
}

const VITAL_KEYS = ['systolic', 'diastolic', 'pulse', 'sugarFasting', 'sugarRandom', 'hba1c', 'cholesterol', 'ldl', 'hdl', 'triglycerides', 'weightKg', 'heightCm', 'waistCm', 'creatinine', 'urea', 'uricAcid', 'alt', 'ast', 'tsh', 'hemoglobin']

const vitalsReading = z.object({
  systolic: int(50, 260),
  diastolic: int(30, 160),
  pulse: int(20, 250),
  sugarFasting: num(20, 700),
  sugarRandom: num(20, 900),
  hba1c: num(3, 20),
  cholesterol: num(50, 600),
  ldl: num(10, 400),
  hdl: num(5, 150),
  triglycerides: num(20, 3000),
  weightKg: num(1, 350),
  heightCm: num(30, 250),
  waistCm: num(30, 250),
  creatinine: num(0.1, 20),
  urea: num(1, 400),
  uricAcid: num(0.5, 20),
  alt: num(1, 5000),
  ast: num(1, 5000),
  tsh: num(0.001, 100),
  hemoglobin: num(2, 25),
  notes: text(),
}).superRefine(anyOf(VITAL_KEYS, 'Enter at least one reading'))

const pregnancy = z.object({
  lmp: day,
  gravida: int(1, 30),
  para: int(0, 30),
  abortions: int(0, 30),
  cesareans: int(0, 15),
  bloodGroup: z.enum(['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional().default(''),
  status: z.enum(['ongoing', 'delivered', 'ended']).optional().default('ongoing'),
  outcomeOn: day.or(z.literal('')).optional().default(''),
  outcomeNote: text(),
  doneMilestones: z.array(z.string().max(40)).max(30).optional().default([]),
  notes: text(1000),
})

const pregnancyVisit = z.object({
  weightKg: num(30, 250),
  systolic: int(50, 260),
  diastolic: int(30, 160),
  fetalHeartRate: int(60, 220),
  fundalHeightCm: num(5, 50),
  efwGrams: int(50, 6000),
  // Ultrasound biometry: biparietal diameter, head and abdominal circumference, femur length (mm), amniotic fluid index (cm).
  bpdMm: num(10, 120),
  hcMm: num(50, 400),
  acMm: num(40, 450),
  flMm: num(5, 90),
  afiCm: num(0, 40),
  presentation: z.enum(['', 'cephalic', 'breech', 'transverse']).optional().default(''),
  ultrasound: text(1000),
  notes: text(),
})

// Gynecology outside pregnancy: the cycle, contraception and the Pap smear.
const cycle = z.object({
  lmp: day.or(z.literal('')).optional().default(''),
  cycleDays: int(10, 120),
  periodDays: int(1, 20),
  pattern: z.enum(['', 'regular', 'irregular', 'amenorrhea', 'menopause']).optional().default(''),
  flow: z.enum(['', 'light', 'normal', 'heavy']).optional().default(''),
  painful: z.boolean().optional().default(false),
  notes: text(),
})

const CONTRACEPTION_METHODS = ['iud-copper', 'iud-hormonal', 'implant', 'injection', 'pills', 'other']

const contraception = z.object({
  method: z.enum(CONTRACEPTION_METHODS),
  changeOn: day.or(z.literal('')).optional().default(''),
  removedOn: day.or(z.literal('')).optional().default(''),
  notes: text(),
})

const pap = z.object({
  result: z.enum(['', 'normal', 'ascus', 'lsil', 'hsil', 'other']).optional().default(''),
  hpv: z.enum(['', 'negative', 'positive']).optional().default(''),
  nextOn: day.or(z.literal('')).optional().default(''),
  notes: text(),
})

const surgery = z.object({
  name: z.string().trim().min(2).max(160),
  hospital: text(160),
  time: z.string().regex(/^\d{2}:\d{2}$/).or(z.literal('')).optional().default(''),
  cost: num(0, 10_000_000),
  deposit: num(0, 10_000_000),
  checklist: z.object({
    labs: z.boolean().default(false),
    fasting: z.boolean().default(false),
    consent: z.boolean().default(false),
    anesthesia: z.boolean().default(false),
    admission: z.boolean().default(false),
  }).prefault({}),
  status: z.enum(['planned', 'done', 'cancelled']).optional().default('planned'),
  stitchesOn: day.or(z.literal('')).optional().default(''),
  stitchesRemoved: z.boolean().optional().default(false),
  postOpNotes: text(1000),
  notes: text(1000),
}).refine((value) => value.deposit == null || value.cost == null || value.deposit <= value.cost, { message: 'The deposit is more than the cost', path: ['deposit'] })

const bodyMark = z.object({
  view: z.enum(['front', 'back']),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  label: z.string().trim().min(1).max(80),
  note: text(),
})

const cast = z.object({
  area: z.string().trim().min(2).max(80),
  type: z.enum(['cast', 'splint']).optional().default('cast'),
  removeOn: day,
  removedOn: day.or(z.literal('')).optional().default(''),
  notes: text(),
})

const lens = z.object({
  sph: num(-30, 30),
  cyl: num(-15, 15),
  axis: int(0, 180),
  add: num(0, 4),
}).prefault({})

const eyeExam = z.object({
  vaRight: text(12),
  vaLeft: text(12),
  iopRight: num(3, 80),
  iopLeft: num(3, 80),
  right: lens,
  left: lens,
  pd: num(40, 80),
  notes: text(),
}).superRefine((value, ctx) => {
  const filled = value.vaRight || value.vaLeft || value.iopRight != null || value.iopLeft != null || value.pd != null
    || [value.right, value.left].some((side) => Object.values(side).some((item) => item != null))
  if (!filled) ctx.addIssue({ code: 'custom', message: 'Enter at least one finding', path: [] })
})

const laserSession = z.object({
  device: text(80),
  area: z.string().trim().min(2).max(80),
  fluence: num(0, 200),
  spotMm: num(0, 50),
  pulseMs: num(0, 1000),
  pulses: int(0, 100_000),
  skinType: z.enum(['', 'I', 'II', 'III', 'IV', 'V', 'VI']).optional().default(''),
  reaction: text(),
  notes: text(),
})

const physioSession = z.object({
  painScore: int(0, 10),
  joint: text(80),
  movement: text(80),
  rangeDeg: int(0, 360),
  exercises: text(1000),
  notes: text(),
}).superRefine(anyOf(['painScore', 'rangeDeg', 'exercises', 'notes'], 'Enter the pain score, the range or a note'))

const nutritionVisit = z.object({
  goal: z.enum(['', 'lose', 'maintain', 'gain']).optional().default(''),
  calories: int(400, 6000),
  proteinG: int(0, 400),
  fatPercent: num(3, 70),
  meals: text(2000),
  notes: text(),
}).superRefine(anyOf(['goal', 'calories', 'proteinG', 'fatPercent', 'meals', 'notes'], 'Enter the calories, the body fat or the meal plan'))

const ecg = z.object({
  rhythm: z.enum(['', 'sinus', 'af', 'flutter', 'svt', 'bradycardia', 'other']).optional().default(''),
  rate: int(20, 300),
  prMs: int(40, 400),
  qrsMs: int(40, 250),
  qtcMs: int(250, 700),
  st: z.enum(['', 'normal', 'elevation', 'depression']).optional().default(''),
  finding: text(),
  notes: text(),
}).superRefine(anyOf(['rhythm', 'rate', 'prMs', 'qrsMs', 'qtcMs', 'st', 'finding'], 'Enter at least one finding'))

const echo = z.object({
  ef: int(5, 80),
  lvidd: int(20, 90),
  la: int(15, 80),
  pasp: int(10, 150),
  wall: z.enum(['', 'normal', 'hypokinesia', 'akinesia']).optional().default(''),
  valves: text(),
  effusion: z.enum(['', 'none', 'small', 'moderate', 'large']).optional().default(''),
  notes: text(),
}).superRefine(anyOf(['ef', 'lvidd', 'la', 'pasp', 'wall', 'valves', 'effusion', 'notes'], 'Enter at least one finding'))

// Blood thinner follow-up: the INR against the patient's target range, and the next test.
const inr = z.object({
  inr: z.number().min(0.5).max(15),
  targetLow: z.number().min(1).max(5).optional().default(2),
  targetHigh: z.number().min(1).max(6).optional().default(3),
  drug: z.enum(['', 'warfarin', 'acenocoumarol']).optional().default(''),
  weeklyDoseMg: num(0, 200),
  nextOn: day.or(z.literal('')).optional().default(''),
  notes: text(),
}).refine((value) => value.targetLow < value.targetHigh, { message: 'The target range is the wrong way round', path: ['targetHigh'] })

const neuroExam = z.object({
  consciousness: z.enum(['', 'alert', 'drowsy', 'stupor', 'coma']).optional().default(''),
  gcs: int(3, 15),
  pupils: z.enum(['', 'equal', 'unequal', 'fixed']).optional().default(''),
  powerRight: int(0, 5),
  powerLeft: int(0, 5),
  sensation: z.enum(['', 'normal', 'reduced', 'absent']).optional().default(''),
  gait: z.enum(['', 'normal', 'ataxic', 'hemiparetic', 'unable']).optional().default(''),
  cranial: text(),
  notes: text(),
}).superRefine(anyOf(['consciousness', 'gcs', 'pupils', 'powerRight', 'powerLeft', 'sensation', 'gait', 'cranial', 'notes'], 'Enter at least one finding'))

const seizure = z.object({
  type: z.enum(['focal', 'generalized', 'absence', 'unknown']),
  durationMin: int(0, 240),
  notes: text(),
})

const headache = z.object({
  score: int(0, 10),
  site: text(80),
  quality: z.enum(['', 'throbbing', 'pressure', 'stabbing']).optional().default(''),
  aura: z.boolean().optional().default(false),
  notes: text(),
}).superRefine(anyOf(['score', 'site', 'notes'], 'Enter the severity or a note'))

const stroke = z.object({
  nihss: z.number().int().min(0).max(42),
  side: z.enum(['', 'left', 'right', 'bilateral']).optional().default(''),
  thrombolysis: z.boolean().optional().default(false),
  notes: text(),
})

const eeg = z.object({
  result: z.enum(['', 'normal', 'slow', 'epileptiform']).optional().default(''),
  finding: text(),
  notes: text(),
}).superRefine(anyOf(['result', 'finding', 'notes'], 'Enter the result or a finding'))

// A vaccine dose given to a child: a code from the schedule (e.g. 'penta1') or the name of an extra vaccine.
const vaccine = z.object({
  vaccine: z.string().trim().min(1).max(60),
  extra: z.boolean().optional().default(false),
  batch: text(40),
  notes: text(),
})

/** The shape of each tool's records, by tool and kind. */
export const TOOL_KINDS = {
  growth: { vaccine },
  vitals: { reading: vitalsReading },
  heart: { ecg, echo, inr },
  neuro: { exam: neuroExam, seizure, headache, stroke, eeg },
  pregnancy: { pregnancy, visit: pregnancyVisit, cycle, contraception, pap },
  surgery: { operation: surgery },
  body: { mark: bodyMark, cast },
  eye: { exam: eyeExam },
  laser: { session: laserSession },
  physio: { session: physioSession },
  nutrition: { visit: nutritionVisit },
}

/** Kinds that belong to another entry of the same tool (a pregnancy's visits). */
export const CHILD_KINDS = { pregnancy: { visit: 'pregnancy' } }
