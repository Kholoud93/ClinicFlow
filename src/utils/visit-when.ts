import type { TFunction } from 'i18next'
import { formatTime, formatVisitDate } from './formatDate.ts'

/** A visit's weekday, date and hour, or "by arrival" for a clinician who sees patients in arrival order. */
export function visitWhen(t: TFunction, visit: { date: string; time: string; byArrival?: boolean }, language: string): string {
  return `${formatVisitDate(visit.date, language)}، ${visitHour(t, visit, language)}`
}

/** Just the hour, or "by arrival". */
export function visitHour(t: TFunction, visit: { time: string; byArrival?: boolean }, language: string): string {
  return visit.byArrival ? t('appointments.byArrival') : formatTime(visit.time, language)
}
