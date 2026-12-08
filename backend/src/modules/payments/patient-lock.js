import { withRecordLock } from '../../utils/record-lock.js'
import { Patient } from '../patients/patient.model.js'

/**
 * Runs `work` while holding the patient's money lock, so two desks can't both
 * check the same balance (or what is left on an invoice) and then both pay.
 */
export function withPatientLock(clinicId, patientId, work) {
  return withRecordLock(
    Patient,
    { _id: patientId, clinicId },
    'moneyLockUntil',
    { busy: 'Another payment for this patient is being saved; try again', missing: 'Patient not found' },
    work,
  )
}
