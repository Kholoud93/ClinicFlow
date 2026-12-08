import type { TFunction } from 'i18next'
import type { PatientPackage, SessionPackage } from '../types/package.types.ts'

/** What is left on a patient's package: sessions, or pulses for a pulse package. */
export function packageBalance(item: PatientPackage) {
  const pulses = item.unit === 'pulses'
  const used = pulses ? item.pulsesUsed : item.sessionsUsed
  const total = pulses ? item.pulsesTotal : item.sessionsTotal
  return { pulses, used, total, left: Math.max(0, total - used) }
}

/** "3 of 6 sessions used" or "1,200 of 3,000 pulses used · 1,800 left". */
export function packageUsage(t: TFunction, item: PatientPackage, language: string) {
  const { pulses, used, total, left } = packageBalance(item)
  if (!pulses) return t('packages.usedOf', { used, total })
  const number = (value: number) => value.toLocaleString(language)
  return t('packages.pulsesUsedOf', { used: number(used), total: number(total), left: number(left) })
}

/** The size of a package: "6 sessions" or "3,000 pulses". */
export function packageSize(t: TFunction, item: SessionPackage, language: string) {
  return item.unit === 'pulses'
    ? t('packages.pulseCount', { value: item.pulseCount.toLocaleString(language) })
    : String(item.sessionCount)
}
