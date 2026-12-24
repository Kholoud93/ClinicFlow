import { usePackages, usePatientPackages } from '../../../hooks/use-clinic.ts'
import type { ClinicService } from '../../../types/catalog.types.ts'
import type { PatientPackage, SessionPackage } from '../../../types/package.types.ts'
import { clinicTodayIso } from '../../../utils/formatDate.ts'

/** Whether a package covers a visit of this service (as the server decides when the visit finishes). */
export function packageCovers(pack: SessionPackage | undefined, service: ClinicService | undefined) {
  if (!pack || !service) return false
  if (pack.serviceIds.length) return pack.serviceIds.includes(service.id)
  if (pack.unit === 'pulses') return pack.department === service.department && service.pricePerPulse > 0
  return pack.department === 'therapy' && service.department === 'therapy'
}

export function packageLeft(enrollment: PatientPackage) {
  return enrollment.unit === 'pulses' ? enrollment.pulsesTotal - enrollment.pulsesUsed : enrollment.sessionsTotal - enrollment.sessionsUsed
}

/**
 * The package a new visit is paid from: one the patient already has that covers the service,
 * or one sold right here. Neither: null.
 */
export function useVisitPackage(patientId: string, service: ClinicService | undefined, timezone?: string) {
  const packages = usePackages()
  const enrollments = usePatientPackages(patientId)
  const today = clinicTodayIso(timezone)
  const byId = new Map((packages.data ?? []).map((item) => [item.id, item]))
  const held = patientId
    ? (enrollments.data ?? []).find(
        (item) => item.patientId === patientId && item.status === 'active' && item.expiresOn >= today && packageLeft(item) > 0 && packageCovers(byId.get(item.packageId), service),
      )
    : undefined
  const forSale = (packages.data ?? []).filter((item) => item.active && packageCovers(item, service))
  return { held, heldPackage: held ? byId.get(held.packageId) : undefined, forSale }
}
