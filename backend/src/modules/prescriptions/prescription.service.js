import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { DEPARTMENT } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { assertCanReadPatient, scopeFilter } from '../clinical-access/clinical-access.js'
import { findClinicianForUser } from '../doctors/doctor.service.js'
import { MedicalRecord } from '../medical-records/medical-record.model.js'
import { Patient } from '../patients/patient.model.js'
import { countUses } from '../drugs/drug.service.js'
import { PRESCRIPTION_STATUS, Prescription } from './prescription.model.js'

function prescriptionReference() {
  return `RX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
}

function assertObjectId(value, message) {
  if (!mongoose.Types.ObjectId.isValid(String(value))) {
    throw new ApiError(400, message)
  }
}

// Only a clinician with a prescribing profile in this clinic can prescribe: a
// psychiatrist, or a doctor in a general clinic (therapists never). The
// prescriber is always the signed-in user, never a client value.
const PRESCRIBING_DEPARTMENTS = [DEPARTMENT.PSYCHIATRY, DEPARTMENT.GENERAL]
export async function requirePrescriber(clinicId, user) {
  const doctor = await findClinicianForUser(clinicId, user)
  if (!doctor || !PRESCRIBING_DEPARTMENTS.includes(doctor.department)) {
    throw new ApiError(403, 'Only a doctor in this clinic can prescribe')
  }
  if (doctor.status !== 'active') {
    throw new ApiError(403, 'Your clinician profile is not active')
  }
  return doctor
}

export async function createPrescription(clinicId, user, input, scope = null) {
  const doctor = await requirePrescriber(clinicId, user)
  assertObjectId(input.patientId, 'Patient does not belong to this clinic')
  // Only for a patient on the prescriber's care team; issuing one would otherwise add them to it.
  if (scope) assertCanReadPatient(scope, input.patientId, 'Patient not found')
  const patient = await Patient.findOne({ _id: input.patientId, clinicId })
  if (!patient) {
    throw new ApiError(400, 'Patient does not belong to this clinic')
  }

  if (input.recordId) {
    assertObjectId(input.recordId, 'Record does not belong to this patient')
    const record = await MedicalRecord.findOne({ _id: input.recordId, clinicId, patientId: patient._id })
    if (!record) {
      throw new ApiError(400, 'Record does not belong to this patient')
    }
  }

  const prescription = await Prescription.create({
    clinicId,
    patientId: patient._id,
    doctorId: doctor._id,
    recordId: input.recordId || null,
    reference: prescriptionReference(),
    date: input.date,
    items: input.items,
    diagnosis: input.diagnosis || '',
    notes: input.notes || '',
    createdBy: user._id,
  })
  await countUses(clinicId, input.items)
  return prescription.toSafeObject()
}

export async function listPrescriptions(clinicId, scope, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.patientId) {
    assertObjectId(query.patientId, 'Invalid patient')
    filter.patientId = query.patientId
  }
  if (query.status) filter.status = query.status
  if (!scopeFilter(scope, filter)) {
    return { items: [], meta: buildMeta({ page, limit, total: 0 }) }
  }

  const [items, total] = await Promise.all([
    Prescription.find(filter).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limit),
    Prescription.countDocuments(filter),
  ])
  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

async function findScoped(clinicId, prescriptionId) {
  assertObjectId(prescriptionId, 'Prescription not found')
  const prescription = await Prescription.findOne({ _id: prescriptionId, clinicId })
  if (!prescription) {
    throw new ApiError(404, 'Prescription not found')
  }
  return prescription
}

export async function getPrescription(clinicId, scope, prescriptionId) {
  const prescription = await findScoped(clinicId, prescriptionId)
  assertCanReadPatient(scope, prescription.patientId, 'Prescription not found')
  return prescription.toSafeObject()
}

export async function cancelPrescription(clinicId, user, prescriptionId, { reason } = {}, { oversight = false } = {}) {
  const doctor = oversight ? null : await requirePrescriber(clinicId, user)
  const prescription = await findScoped(clinicId, prescriptionId)
  if (doctor && prescription.doctorId.toString() !== doctor._id.toString()) {
    throw new ApiError(403, 'Only the prescribing doctor can cancel this prescription')
  }
  if (prescription.status === PRESCRIPTION_STATUS.CANCELLED) {
    throw new ApiError(409, 'Prescription is already cancelled')
  }
  prescription.status = PRESCRIPTION_STATUS.CANCELLED
  prescription.cancelledAt = new Date()
  prescription.cancelReason = reason || ''
  await prescription.save()
  return prescription.toSafeObject()
}

export async function deletePrescription(clinicId, user, prescriptionId, { oversight = false } = {}) {
  // The prescribing doctor, or the clinic owner or an admin.
  const doctor = oversight ? null : await requirePrescriber(clinicId, user)
  const prescription = await findScoped(clinicId, prescriptionId)
  if (doctor && prescription.doctorId.toString() !== doctor._id.toString()) {
    throw new ApiError(403, 'Only the prescribing doctor can delete this prescription')
  }
  const patientId = prescription.patientId.toString()
  await prescription.deleteOne()
  return { id: prescriptionId, patientId }
}
