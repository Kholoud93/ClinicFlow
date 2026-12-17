import type { TFunction } from 'i18next'
import { formatDate, formatDateTime, formatTime } from './formatDate.ts'

/** A visit's day and hour, or its day and "by arrival" for a clinician who sees patients in arrival order. */
export function visitWhen(t: TFunction, visit: { date: string; time: string; byArrival?: boolean }, language: string): string {
  return visit.byArrival ? `${formatDate(visit.date, language)}، ${t('appointments.byArrival')}` : formatDateTime(visit.date, visit.time, language)
}

/** Just the hour, or "by arrival". */
export function visitHour(t: TFunction, visit: { time: string; byArrival?: boolean }, language: string): string {
  return visit.byArrival ? t('appointments.byArrival') : formatTime(visit.time, language)
}
