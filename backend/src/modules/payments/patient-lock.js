import { withRecordLock } from '../../utils/record-lock.js'
import { Patient } from '../patients/patient.model.js'

/**
 * Runs `work` while holding the patient's money lock, so two desks can't both
 * check the same balance (or what is left on an invoice) and then both pay.
 */
/**
 * Runs `work` while no other visit of the patient takes pulses from their
 * packages, so a draw and a failed draw's undo never interleave.
 */
export function withPulseLock(clinicId, patientId, work) {
  return withRecordLock(
    Patient,
    { _id: patientId, clinicId },
    'pulseLockUntil',
    { busy: 'Another visit of this patient is using their pulses; try again', missing: 'Patient not found' },
    work,
  )
}

export function withPatientLock(clinicId, patientId, work) {
  return withRecordLock(
    Patient,
    { _id: patientId, clinicId },
    'moneyLockUntil',
    { busy: 'Another payment for this patient is being saved; try again', missing: 'Patient not found' },
    work,
  )
}
