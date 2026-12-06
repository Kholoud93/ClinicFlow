import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { DEPARTMENT } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { assertCanReadClinicalItem, scopeFilter } from '../clinical-access/clinical-access.js'
import { findClinicianForUser } from '../doctors/doctor.service.js'
import { MedicalRecord } from '../medical-records/medical-record.model.js'
import { Patient } from '../patients/patient.model.js'
import { PRESCRIPTION_STATUS, Prescription } from './prescription.model.js'

function prescriptionReference() {
  return `RX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
}

function assertObjectId(value, message) {
  if (!mongoose.Types.ObjectId.isValid(String(value))) {
    throw new ApiError(400, message)
  }
}

// Only a psychiatrist with a psychiatry clinician profile in this clinic can
// prescribe. The prescriber is always the signed-in user, never a client value.
async function requirePrescriber(clinicId, user) {
  const doctor = await findClinicianForUser(clinicId, user)
  if (!doctor || doctor.department !== DEPARTMENT.PSYCHIATRY) {
    throw new ApiError(403, 'Only a psychiatrist in this clinic can prescribe')
  }
  if (doctor.status !== 'active') {
    throw new ApiError(403, 'Your clinician profile is not active')
  }
  return doctor
}

export async function createPrescription(clinicId, user, input) {
  const doctor = await requirePrescriber(clinicId, user)
  assertObjectId(input.patientId, 'Patient does not belong to this clinic')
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
    notes: input.notes || '',
    createdBy: user._id,
  })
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
  if (!scopeFilter(scope, filter, { byAuthor: true })) {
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
  assertCanReadClinicalItem(scope, prescription, 'Prescription not found')
  return prescription.toSafeObject()
}

export async function cancelPrescription(clinicId, user, prescriptionId, { reason } = {}) {
  const doctor = await requirePrescriber(clinicId, user)
  const prescription = await findScoped(clinicId, prescriptionId)
  if (prescription.doctorId.toString() !== doctor._id.toString()) {
    throw new ApiError(403, 'Only the prescribing psychiatrist can cancel this prescription')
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

export async function deletePrescription(clinicId, user, prescriptionId) {
  const doctor = await requirePrescriber(clinicId, user)
  const prescription = await findScoped(clinicId, prescriptionId)
  if (prescription.doctorId.toString() !== doctor._id.toString()) {
    throw new ApiError(403, 'Only the prescribing psychiatrist can delete this prescription')
  }
  const patientId = prescription.patientId.toString()
  await prescription.deleteOne()
  return { id: prescriptionId, patientId }
}
