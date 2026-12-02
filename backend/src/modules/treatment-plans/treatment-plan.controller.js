import { sendSuccess } from '../../utils/response.js'
import * as planService from './treatment-plan.service.js'

export async function create(req, res) {
  const data = await planService.createPlan(req.clinicId, req.user, req.body)
  return sendSuccess(res, { status: 201, message: 'Treatment plan saved', data })
}

export async function list(req, res) {
  const result = await planService.listPlans(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Treatment plans retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await planService.getPlan(req.clinicId, req.params.planId)
  return sendSuccess(res, { message: 'Treatment plan details', data })
}

export async function update(req, res) {
  const data = await planService.updatePlan(req.clinicId, req.user, req.params.planId, req.body)
  return sendSuccess(res, { message: 'Treatment plan updated', data })
}
