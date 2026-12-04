import type { TFunction } from 'i18next'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { formatDateTime } from '../../../utils/formatDate.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'

/** A wa.me link with a ready cancellation message, or null when the patient has no usable phone. */
export function cancellationWhatsappLink(
  t: TFunction,
  language: string,
  appointment: Appointment,
  patient?: Patient,
  clinic?: Clinic,
) {
  if (!patient?.phone || !clinic) return null
  const message = t('appointments.cancellation.whatsappMessage', {
    name: patient.firstName,
    clinic: clinic.name,
    when: formatDateTime(appointment.date, appointment.time, language),
    phone: clinic.phone,
  })
  return whatsappLink(patient.phone, message)
}
