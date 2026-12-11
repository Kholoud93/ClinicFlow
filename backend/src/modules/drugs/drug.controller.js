import { sendSuccess } from '../../utils/response.js'
import * as drugService from './drug.service.js'

export async function list(req, res) {
  const data = await drugService.listDrugs(req.clinic)
  return sendSuccess(res, { message: 'Drugs', data })
}

export async function create(req, res) {
  const data = await drugService.createDrug(req.clinic, req.body)
  return sendSuccess(res, { status: 201, message: 'Drug added', data })
}

export async function update(req, res) {
  const data = await drugService.updateDrug(req.clinicId, req.params.drugId, req.body)
  return sendSuccess(res, { message: 'Drug saved', data })
}

export async function remove(req, res) {
  await drugService.deleteDrug(req.clinicId, req.params.drugId)
  return sendSuccess(res, { message: 'Drug deleted', data: null })
}
