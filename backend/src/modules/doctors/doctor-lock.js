import { withRecordLock } from '../../utils/record-lock.js'
import { Doctor } from './doctor.model.js'

/**
 * Runs `work` while holding the clinician's booking lock, so two bookings
 * can't both find a slot free and then both take it.
 */
export function withDoctorLock(clinicId, doctorId, work) {
  return withRecordLock(
    Doctor,
    { _id: doctorId, clinicId },
    'bookingLockUntil',
    { busy: 'Another booking for this clinician is being saved; try again', missing: 'Doctor not found' },
    work,
  )
}
