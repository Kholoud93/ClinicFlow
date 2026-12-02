import mongoose from 'mongoose'
import { APPOINTMENT_STATUS, CLINIC_ROLE } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { Appointment } from '../appointments/appointment.model.js'
import { findClinicianForUser } from '../doctors/doctor.service.js'
import { MedicalRecord } from '../medical-records/medical-record.model.js'
import { Prescription } from '../prescriptions/prescription.model.js'
import { TreatmentPlan } from '../treatment-plans/treatment-plan.model.js'

// Owners and admins oversee the whole clinic and can read every clinical note
// (every read is written to the audit log). Clinicians only read notes for
// patients on their own care team.
export const OVERSIGHT_ROLES = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN]

/**
 * Who the signed-in member may read clinical notes for.
 * - all: true for owners and admins.
 * - doctor: the member's own clinician profile, or null.
 * - patientIds: the care team's patients (as strings) when all is false.
 *
 * A clinician is on a patient's care team when they have a non-cancelled
 * appointment with the patient, or have written a note, treatment plan or
 * prescription for them.
 */
export async function clinicalScope(req) {
  if (req.clinicalScope) {
    return req.clinicalScope
  }
  const doctor = await findClinicianForUser(req.clinicId, req.user)
  const all = OVERSIGHT_ROLES.includes(req.membership?.role)
  let patientIds = null

  if (!all) {
    if (!doctor) {
      patientIds = new Set()
    } else {
      const byDoctor = { clinicId: req.clinicId, doctorId: doctor._id }
      const lists = await Promise.all([
        Appointment.distinct('patientId', { ...byDoctor, status: { $ne: APPOINTMENT_STATUS.CANCELLED } }),
        MedicalRecord.distinct('patientId', byDoctor),
        TreatmentPlan.distinct('patientId', byDoctor),
        Prescription.distinct('patientId', byDoctor),
      ])
      patientIds = new Set(lists.flat().map((id) => id.toString()))
    }
  }

  req.clinicalScope = { all, doctor, patientIds }
  return req.clinicalScope
}

export function canReadPatient(scope, patientId) {
  return scope.all || scope.patientIds.has(String(patientId))
}

// Hides a patient's notes from someone outside their care team. A 404 avoids
// telling the caller that the note exists.
export function assertCanReadPatient(scope, patientId, message = 'Not found') {
  if (!canReadPatient(scope, patientId)) {
    throw new ApiError(404, message)
  }
}

// Narrows a list filter to the care team. Returns false when the caller asked
// for a patient they cannot read, so the list is empty.
export function scopeFilter(scope, filter) {
  if (scope.all) {
    return true
  }
  if (filter.patientId) {
    return scope.patientIds.has(String(filter.patientId))
  }
  filter.patientId = { $in: [...scope.patientIds].map((id) => new mongoose.Types.ObjectId(id)) }
  return true
}
