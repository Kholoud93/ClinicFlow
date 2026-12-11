import type { GrowthMetric } from '../../types/specialty-tools.types.ts'
import { WHO_LMS } from './who-lms.ts'

/** The WHO curves shown behind a child's chart, lowest first. */
export const PERCENTILES = [3, 15, 50, 85, 97] as const
export const WHO_MAX_MONTHS = 60

// z-scores of the percentiles above.
const Z: Record<(typeof PERCENTILES)[number], number> = { 3: -1.880794, 15: -1.036433, 50: 0, 85: 1.036433, 97: 1.880794 }

type Sex = 'male' | 'female'
type Lms = readonly [number, number, number]

function lmsAt(sex: Sex, metric: GrowthMetric, months: number): Lms | null {
  if (months < 0 || months > WHO_MAX_MONTHS) return null
  const table = WHO_LMS[sex][metric] as readonly Lms[]
  const low = Math.floor(months)
  const high = Math.min(Math.ceil(months), WHO_MAX_MONTHS)
  if (low === high) return table[low]
  const k = months - low
  return table[low].map((value, index) => value + (table[high][index] - value) * k) as unknown as Lms
}

/** The measurement at a z-score (WHO LMS method). */
function valueAt([l, m, s]: Lms, z: number) {
  return l === 0 ? m * Math.exp(s * z) : m * (1 + l * s * z) ** (1 / l)
}

function zScore([l, m, s]: Lms, value: number) {
  return l === 0 ? Math.log(value / m) / s : ((value / m) ** l - 1) / (l * s)
}

// Standard normal CDF (Abramowitz–Stegun 7.1.26), accurate to about 1e-7.
function normalCdf(z: number) {
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2))
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
  const erf = 1 - poly * Math.exp(-(z * z) / 2)
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2
}

/** Whether WHO curves apply: known sex and an age up to five years. */
export function hasCurves(sex: string, months: number | null | undefined): sex is Sex {
  return (sex === 'male' || sex === 'female') && months != null && months >= 0 && months <= WHO_MAX_MONTHS
}

/** The child's percentile for one measurement, from 0.1 to 99.9, or null outside the WHO range. */
export function percentileOf(sex: string, metric: GrowthMetric, months: number | null, value: number | null) {
  if (value == null || value <= 0 || !hasCurves(sex, months)) return null
  const lms = lmsAt(sex, metric, months as number)
  if (!lms) return null
  const p = normalCdf(zScore(lms, value)) * 100
  return Math.min(99.9, Math.max(0.1, p))
}

/** A readable percentile: whole numbers between 1 and 99, one decimal at the ends. */
export function formatPercentile(p: number) {
  if (p < 1) return '<1'
  if (p > 99) return '>99'
  return String(Math.round(p))
}

/** Points of each WHO percentile curve across [from, to] months. */
export function percentileCurves(sex: Sex, metric: GrowthMetric, from: number, to: number) {
  const start = Math.max(0, from)
  const end = Math.min(WHO_MAX_MONTHS, to)
  const steps = Math.max(Math.ceil((end - start) * 2), 1)
  const ages = Array.from({ length: steps + 1 }, (_, index) => start + ((end - start) * index) / steps)
  return PERCENTILES.map((p) => ({
    p,
    points: ages.map((age) => ({ age, value: valueAt(lmsAt(sex, metric, age) as Lms, Z[p]) })),
  }))
}
