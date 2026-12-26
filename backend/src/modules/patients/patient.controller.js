import { CLINIC_ROLE, MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { CLINIC_TYPE } from '../../constants/clinic-types.js'
import { ApiError } from '../../utils/api-error.js'
import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { AuditLog } from '../audit-logs/audit-log.model.js'
import { canReadPatient, clinicalScope } from '../clinical-access/clinical-access.js'
import * as patientService from './patient.service.js'
import { Patient } from './patient.model.js'
import { notifyPatientAssigned } from '../notifications/notification.service.js'

// Clinicians only reach their own patients. A 404 avoids
// telling them that the patient exists.
async function assertOwnPatient(req, patientId = req.params.patientId) {
  const scope = await clinicalScope(req)
  if (scope.ownPatients && !canReadPatient(scope, patientId)) {
    throw new ApiError(404, 'Patient not found')
  }
}

// Clinical staff see why a patient is flagged; reception only sees the level.
// In a mental-health clinic reception doesn't read or change the file notes either.
function view(req) {
  const clinical = MEDICAL_RECORD_ROLES.includes(req.membership.role)
  return { clinical, hideNotes: !clinical && req.clinic?.type === CLINIC_TYPE.MENTAL_HEALTH }
}

export async function create(req, res) {
  const { specialDiscount, ...input } = req.body
  // Only the owner or an admin decides who gets a standing discount, here as on the patient's file.
  if (specialDiscount?.kind && ![CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN].includes(req.membership?.role)) {
    throw new ApiError(403, 'Only the clinic owner or an admin can set a special discount')
  }
  let data = await patientService.createPatient(req.clinicId, input, view(req), req.user._id)
  await audit(req, 'patient.create', { entityId: data.id, patientId: data.id })
  await notifyPatientAssigned(req.clinicId, { patientId: data.id, doctorIds: [input.primaryDoctorId, input.primaryTherapistId], actorId: req.user._id })
  if (specialDiscount?.kind) {
    data = await patientService.setSpecialDiscount(req.clinicId, data.id, req.user, specialDiscount, view(req))
    await audit(req, 'patient.special-discount', { entityId: data.id, patientId: data.id })
  }
  return sendSuccess(res, { status: 201, message: 'Patient created successfully', data })
}

export async function importPatients(req, res) {
  const { rows, dryRun = false } = req.body
  const data = await patientService.importPatients(req.clinicId, rows, { dryRun })
  if (!dryRun) {
    await audit(req, 'patient.import')
  }
  return sendSuccess(res, {
    status: dryRun ? 200 : 201,
    message: dryRun ? 'Import checked' : 'Patients imported',
    data,
  })
}

export async function list(req, res) {
  const scope = await clinicalScope(req)
  const onlyIds = scope.ownPatients ? [...scope.patientIds] : null
  const result = await patientService.listPatients(req.clinicId, req.query, view(req), onlyIds)
  return sendSuccess(res, { message: 'Patients retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  await assertOwnPatient(req)
  const data = await patientService.getPatient(req.clinicId, req.params.patientId, view(req))
  await audit(req, 'patient.view', { entityId: data.id, patientId: data.id })
  return sendSuccess(res, { message: 'Patient details', data })
}

export async function update(req, res) {
  await assertOwnPatient(req)
  const before = await Patient.findOne({ _id: req.params.patientId, clinicId: req.clinicId }).select('primaryDoctorId primaryTherapistId')
  const data = await patientService.updatePatient(req.clinicId, req.params.patientId, req.body, view(req))
  await audit(req, 'patient.update', { entityId: data.id, patientId: data.id })
  // Only a clinician newly put in charge of the patient is told.
  const added = [
    req.body.primaryDoctorId && req.body.primaryDoctorId !== String(before?.primaryDoctorId ?? '') ? req.body.primaryDoctorId : null,
    req.body.primaryTherapistId && req.body.primaryTherapistId !== String(before?.primaryTherapistId ?? '') ? req.body.primaryTherapistId : null,
  ]
  await notifyPatientAssigned(req.clinicId, { patientId: data.id, doctorIds: added, actorId: req.user._id })
  return sendSuccess(res, { message: 'Patient updated successfully', data })
}

export async function remove(req, res) {
  await assertOwnPatient(req)
  // A file with history goes only when the owner or an admin picks what happens to it.
  const force = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN].includes(req.membership?.role)
  const mode = ['all', 'archive'].includes(req.query.mode) ? req.query.mode : undefined
  // Named now: once deleted, the file can't say who it was.
  const before = await Patient.findOne({ _id: req.params.patientId, clinicId: req.clinicId }).select('firstName lastName').lean()
  const data = await patientService.deletePatient(req.clinicId, req.params.patientId, { force, mode })
  const patientName = before ? `${before.firstName} ${before.lastName}`.trim() : ''
  // Entries written before names were kept on them would read blank once the file is gone.
  if (patientName && !data.archived) {
    await AuditLog.updateMany({ clinicId: req.clinicId, patientId: data.id, patientName: { $in: ['', null] } }, { $set: { patientName } })
  }
  await audit(req, data.archived ? 'patient.archive' : 'patient.delete', { entityId: data.id, patientId: data.id, patientName })
  return sendSuccess(res, { message: 'Patient deleted', data })
}

export async function addConsent(req, res) {
  await assertOwnPatient(req)
  const data = await patientService.addConsent(req.clinicId, req.params.patientId, req.user, req.body, view(req))
  await audit(req, 'patient.consent', { entityId: data.id, patientId: data.id })
  return sendSuccess(res, { status: 201, message: 'Consent recorded', data })
}

export async function withdrawConsent(req, res) {
  await assertOwnPatient(req)
  const data = await patientService.withdrawConsent(
    req.clinicId,
    req.params.patientId,
    req.params.consentId,
    req.user,
    view(req),
  )
  await audit(req, 'patient.consent', { entityId: data.id, patientId: data.id })
  return sendSuccess(res, { message: 'Consent withdrawn', data })
}

// Only a clinician on the patient's care team (or any clinician who is also
// an owner or admin) can change the safety flag.
export async function setRiskFlag(req, res) {
  const scope = await clinicalScope(req)
  if (!scope.doctor) {
    throw new ApiError(403, 'Only a clinician can change the risk flag')
  }
  if (!canReadPatient(scope, req.params.patientId)) {
    throw new ApiError(403, 'This patient is not on your care team')
  }
  const data = await patientService.setRiskFlag(req.clinicId, req.params.patientId, req.user, req.body, view(req))
  await audit(req, 'patient.risk-flag', { entityId: data.id, patientId: data.id })
  return sendSuccess(res, { message: 'Risk flag updated', data })
}

export async function setSpecialDiscount(req, res) {
  const data = await patientService.setSpecialDiscount(req.clinicId, req.params.patientId, req.user, req.body, view(req))
  await audit(req, 'patient.special-discount', { entityId: data.id, patientId: data.id })
  return sendSuccess(res, { message: 'Special discount updated', data })
}

export async function exportLog(req, res) {
  await audit(req, 'patient.export')
  return sendSuccess(res, { message: 'Export recorded', data: { patients: req.body.patients, records: req.body.records ?? 0 } })
}
