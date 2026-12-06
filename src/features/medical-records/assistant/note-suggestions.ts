import type { MedicalRecord } from '../../../types/record.types.ts'

export type DiagnosisSuggestion = { diagnosis: string; code: string; count: number }
export type PlanSuggestion = { plan: string; count: number; lastDate: string }

const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * Learns from the doctor's own past notes, in the browser: the diagnoses
 * they write most, the code they use for each, and how they treated it.
 * Nothing leaves the clinic and nothing is paid for.
 */
export function learnFromNotes(records: MedicalRecord[], doctorId: string, text: (record: MedicalRecord, field: 'diagnosis' | 'treatment') => string) {
  const mine = records.filter((record) => record.doctorId === doctorId)
  const byDiagnosis = new Map<string, { diagnosis: string; codes: Map<string, number>; plans: Map<string, PlanSuggestion>; count: number }>()

  for (const record of mine) {
    const diagnosis = text(record, 'diagnosis').trim()
    if (!diagnosis) continue
    const key = normalize(diagnosis)
    const entry = byDiagnosis.get(key) ?? { diagnosis, codes: new Map(), plans: new Map(), count: 0 }
    entry.count += 1
    if (record.diagnosisCode) entry.codes.set(record.diagnosisCode, (entry.codes.get(record.diagnosisCode) ?? 0) + 1)
    const plan = text(record, 'treatment').trim()
    if (plan) {
      const planKey = normalize(plan)
      const seen = entry.plans.get(planKey)
      entry.plans.set(planKey, {
        plan: seen && seen.lastDate > record.date ? seen.plan : plan,
        count: (seen?.count ?? 0) + 1,
        lastDate: seen && seen.lastDate > record.date ? seen.lastDate : record.date,
      })
    }
    byDiagnosis.set(key, entry)
  }

  const topCode = (codes: Map<string, number>) => [...codes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''

  const diagnoses: DiagnosisSuggestion[] = [...byDiagnosis.values()]
    .map((entry) => ({ diagnosis: entry.diagnosis, code: topCode(entry.codes), count: entry.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 50)

  return {
    diagnoses,
    /** The code usually written with this diagnosis, if any. */
    codeFor(diagnosis: string) {
      const entry = byDiagnosis.get(normalize(diagnosis))
      return entry ? topCode(entry.codes) : ''
    },
    /** Up to three earlier plans for this diagnosis, most used first. */
    plansFor(diagnosis: string): PlanSuggestion[] {
      const entry = byDiagnosis.get(normalize(diagnosis))
      if (!entry) return []
      return [...entry.plans.values()].sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate)).slice(0, 3)
    },
  }
}
