import { sendSuccess } from '../../utils/response.js'
import * as medicalRecordService from './medical-record.service.js'

export async function create(req, res) {
  const data = await medicalRecordService.createRecord(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Medical record created successfully', data })
}

export async function list(req, res) {
  const result = await medicalRecordService.listRecords(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Medical records retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await medicalRecordService.getRecord(req.clinicId, req.params.recordId)
  return sendSuccess(res, { message: 'Medical record details', data })
}

export async function update(req, res) {
  const data = await medicalRecordService.updateRecord(req.clinicId, req.params.recordId, req.body)
  return sendSuccess(res, { message: 'Medical record updated successfully', data })
}
