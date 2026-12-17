import type { TFunction } from 'i18next'
import type { Clinic } from '../types/clinic.types.ts'
import type { Doctor } from '../types/doctor.types.ts'
import { formatVisitDate } from './formatDate.ts'

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** Western digits written as Arabic ones (٠-٩), for text sent to patients in Arabic. */
export function arabicDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) => ARABIC_DIGITS[Number(digit)])
}

/** "14:30" as «٢:٣٠ م». */
export function arabicTime(time: string): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  const hour = hours % 12 || 12
  return arabicDigits(`${hour}:${String(minutes).padStart(2, '0')}`) + (hours < 12 ? ' ص' : ' م')
}

/** A visit's weekday, date and hour in Arabic words and digits, or "by arrival". */
export function arabicWhen(t: TFunction, visit: { date: string; time: string; byArrival?: boolean }): string {
  const day = arabicDigits(formatVisitDate(visit.date, 'ar'))
  return `${day}، ${visit.byArrival ? t('appointments.byArrival') : arabicTime(visit.time)}`
}

/** The clinic's name as patients read it in Arabic. */
export function arabicClinicName(clinic: Pick<Clinic, 'name' | 'nameAr'>): string {
  return clinic.nameAr || clinic.name
}

/** A clinician's name as patients read it in Arabic, from the clinic's list; else the name given. */
export function arabicDoctorName(doctors: Doctor[] | undefined, doctorId: string | undefined, fallback: string): string {
  const doctor = doctorId ? doctors?.find((item) => item.id === doctorId) : undefined
  return doctor?.nameAr || fallback
}
