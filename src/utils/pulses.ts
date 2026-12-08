import type { Appointment } from '../types/appointment.types.ts'
import type { ClinicService } from '../types/catalog.types.ts'
import type { PatientPackage, SessionPackage } from '../types/package.types.ts'
import { clinicTodayIso } from './formatDate.ts'
import { packageBalance } from './packages.ts'

/** Pulses the patient still has for this service, across their pulse packages (same rule as the server). */
export function pulsesLeft(enrollments: PatientPackage[], packages: SessionPackage[], appointment: Appointment, timezone?: string) {
  const today = clinicTodayIso(timezone)
  return enrollments.reduce((sum, item) => {
    // Expired today is expired, even before the server marks it (same rule as drawPulses).
    if (item.unit !== 'pulses' || item.status !== 'active' || item.expiresOn < today) return sum
    const pack = packages.find((entry) => entry.id === item.packageId)
    if (!pack) return sum
    const covers = pack.serviceIds.length ? pack.serviceIds.includes(appointment.serviceId) : pack.department === appointment.department
    return covers ? sum + packageBalance(item).left : sum
  }, 0)
}

/** What a pulse session is billed: the session fee plus the pulses its packages didn't cover. */
export function pulseCharge(service: ClinicService, appointment: Appointment) {
  const extra = Math.max(0, (appointment.pulses ?? 0) - appointment.pulsesFromPackages)
  return { extra, amount: service.price + extra * service.pricePerPulse }
}
