import type { TFunction } from 'i18next'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { arabicClinicName, arabicWhen } from '../../../utils/patient-text.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'

/** A wa.me link with a ready cancellation message, or null when the patient has no usable phone. Patients always get it in Arabic. */
export function cancellationWhatsappLink(
  ar: TFunction,
  appointment: Appointment,
  patient?: Patient,
  clinic?: Clinic,
) {
  if (!patient?.phone || !clinic) return null
  const message = ar('appointments.cancellation.whatsappMessage', {
    name: patient.firstName,
    clinic: arabicClinicName(clinic),
    when: arabicWhen(ar, appointment),
    phone: clinic.phone,
  })
  return whatsappLink(patient.phone, message)
}
