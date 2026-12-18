import type { TFunction } from 'i18next'
import type { AppNotification } from '../types/common.types.ts'
import { formatDate, formatTime } from './formatDate.ts'

/** A notice's sentence, with the visit's day and time for notices about a booking. */
export function noticeText(t: TFunction, item: AppNotification, language: string) {
  const date = item.visitDate ? formatDate(item.visitDate, language) : ''
  const time = item.visitTime ? formatTime(item.visitTime, language) : ''
  return t(`notifications.${item.type}`, { patient: item.patientName, doctor: item.doctorName, test: item.serviceName ?? '', by: item.byName ?? '', date, time, count: item.count ?? 0 })
}
