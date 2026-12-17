import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { OVERSIGHT_ROLES, clinicalScope } from '../clinical-access/clinical-access.js'
import * as prescriptionService from './prescription.service.js'

export async function create(req, res) {
  const data = await prescriptionService.createPrescription(req.clinicId, req.user, req.body, await clinicalScope(req))
  await audit(req, 'prescription.create', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Prescription issued', data })
}

export async function list(req, res) {
  const result = await prescriptionService.listPrescriptions(req.clinicId, await clinicalScope(req), req.query)
  if (req.query.patientId) {
    await audit(req, 'prescription.list', { patientId: req.query.patientId })
  }
  return sendSuccess(res, { message: 'Prescriptions retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await prescriptionService.getPrescription(req.clinicId, await clinicalScope(req), req.params.prescriptionId)
  await audit(req, 'prescription.view', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Prescription details', data })
}

export async function remove(req, res) {
  const data = await prescriptionService.deletePrescription(req.clinicId, req.user, req.params.prescriptionId, { oversight: OVERSIGHT_ROLES.includes(req.membership?.role) })
  await audit(req, 'prescription.delete', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Prescription deleted', data })
}

export async function cancel(req, res) {
  const data = await prescriptionService.cancelPrescription(req.clinicId, req.user, req.params.prescriptionId, req.body, { oversight: OVERSIGHT_ROLES.includes(req.membership?.role) })
  await audit(req, 'prescription.cancel', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Prescription cancelled', data })
}
