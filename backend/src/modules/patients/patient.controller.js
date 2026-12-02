import { sendSuccess } from '../../utils/response.js'
import * as patientService from './patient.service.js'

export async function create(req, res) {
  const data = await patientService.createPatient(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Patient created successfully', data })
}

export async function list(req, res) {
  const result = await patientService.listPatients(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Patients retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await patientService.getPatient(req.clinicId, req.params.patientId)
  return sendSuccess(res, { message: 'Patient details', data })
}

export async function update(req, res) {
  const data = await patientService.updatePatient(req.clinicId, req.params.patientId, req.body)
  return sendSuccess(res, { message: 'Patient updated successfully', data })
}
