import type { ClinicPlan } from '../types/clinic.types.ts'

/** One plan for every clinic, paid monthly or yearly; the year costs ten months. Matches the API. */
export const planPrices: Record<ClinicPlan, number> = { monthly: 600, yearly: 6000 }

export const clinicPlans = Object.keys(planPrices) as ClinicPlan[]

/** Clinics saved under the old three-tier names were paying by the year. */
export function toClinicPlan(value: unknown): ClinicPlan {
  return value === 'monthly' ? 'monthly' : 'yearly'
}
