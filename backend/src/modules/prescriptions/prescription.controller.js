import { sendSuccess } from '../../utils/response.js'
import * as prescriptionService from './prescription.service.js'

export async function create(req, res) {
  const data = await prescriptionService.createPrescription(req.clinicId, req.user, req.body)
  return sendSuccess(res, { status: 201, message: 'Prescription issued', data })
}

export async function list(req, res) {
  const result = await prescriptionService.listPrescriptions(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Prescriptions retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await prescriptionService.getPrescription(req.clinicId, req.params.prescriptionId)
  return sendSuccess(res, { message: 'Prescription details', data })
}

export async function cancel(req, res) {
  const data = await prescriptionService.cancelPrescription(req.clinicId, req.user, req.params.prescriptionId, req.body)
  return sendSuccess(res, { message: 'Prescription cancelled', data })
}
