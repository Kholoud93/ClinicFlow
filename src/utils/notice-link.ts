import type { AppNotification } from '../types/common.types.ts'

/** Where a notice leads: a finished session opens the patient's file, the rest the visit. */
export function noticeLink(item: AppNotification): string {
  if (item.type === 'doctor-absent') return '/app/appointments?absent=1'
  if (item.type === 'doctor-back') return '/app/appointments'
  if (item.type === 'online-booked') return '/app'
  if ((item.type === 'session-finished' || item.type === 'patient-assigned') && item.patientId) return `/app/patients/${item.patientId}`
  return item.appointmentId ? `/app/appointments/${item.appointmentId}` : '/app'
}
