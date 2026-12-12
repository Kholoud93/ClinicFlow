/**
 * Fetal weight helpers for the antenatal visits.
 *
 * - Estimated fetal weight from head circumference, abdominal circumference and
 *   femur length: Hadlock et al., Am J Obstet Gynecol 1985 (HC/AC/FL model).
 * - Weight-for-gestational-age standard: Hadlock et al., Radiology 1991;181:129-133:
 *   ln(EFW) = 0.578 + 0.332·GA − 0.00354·GA², SD = 12.7% of the predicted weight.
 * The doctor reads the result; these only save the arithmetic.
 */

export const FETAL_MIN_WEEK = 10
export const FETAL_MAX_WEEK = 40
const SD_RATIO = 0.127

/** EFW in grams from HC, AC and FL in millimetres (Hadlock 1985), or null if any is missing. */
export function hadlockEfw(hcMm: number | null | undefined, acMm: number | null | undefined, flMm: number | null | undefined) {
  if (!hcMm || !acMm || !flMm) return null
  const hc = hcMm / 10
  const ac = acMm / 10
  const fl = flMm / 10
  const log10 = 1.326 - 0.00326 * ac * fl + 0.0107 * hc + 0.0438 * ac + 0.158 * fl
  const grams = 10 ** log10
  return Number.isFinite(grams) ? Math.round(grams) : null
}

/** The median weight (grams) at a gestational age in weeks (fractions allowed). */
export function medianWeight(weeks: number) {
  return Math.exp(0.578 + 0.332 * weeks - 0.00354 * weeks * weeks)
}

// z-scores of the curves drawn behind the fetus's line.
const Z: Record<number, number> = { 10: -1.2816, 50: 0, 90: 1.2816 }
export const FETAL_PERCENTILES = [10, 50, 90] as const

export function percentileWeight(p: (typeof FETAL_PERCENTILES)[number], weeks: number) {
  return medianWeight(weeks) * (1 + Z[p] * SD_RATIO)
}

/** Standard normal cumulative distribution (Abramowitz–Stegun 7.1.26). */
function normalCdf(z: number) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2)
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-(z * z) / 2)
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2
}

/** The weight's percentile for its gestational age, or null outside 10–40 weeks. */
export function fetalPercentile(weeks: number, grams: number | null | undefined) {
  if (grams == null || weeks < FETAL_MIN_WEEK || weeks > FETAL_MAX_WEEK) return null
  const median = medianWeight(weeks)
  const z = (grams - median) / (median * SD_RATIO)
  return Math.min(99.9, Math.max(0.1, normalCdf(z) * 100))
}

/** Below the 10th percentile is small for dates, above the 90th large for dates. */
export function fetalSize(percentile: number | null) {
  if (percentile == null) return null
  return percentile < 10 ? 'small' : percentile > 90 ? 'large' : 'normal'
}

export function formatFetalPercentile(value: number) {
  if (value < 1) return '<1'
  if (value > 99) return '>99'
  return String(Math.round(value))
}
