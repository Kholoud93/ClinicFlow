import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { OVERSIGHT_ROLES, clinicalScope } from '../clinical-access/clinical-access.js'
import * as planService from './treatment-plan.service.js'

export async function create(req, res) {
  const data = await planService.createPlan(req.clinicId, req.user, req.body, await clinicalScope(req))
  await audit(req, 'plan.create', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Treatment plan saved', data })
}

export async function list(req, res) {
  const result = await planService.listPlans(req.clinicId, await clinicalScope(req), req.query)
  if (req.query.patientId) {
    await audit(req, 'plan.list', { patientId: req.query.patientId })
  }
  return sendSuccess(res, { message: 'Treatment plans retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await planService.getPlan(req.clinicId, await clinicalScope(req), req.params.planId)
  await audit(req, 'plan.view', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Treatment plan details', data })
}

export async function remove(req, res) {
  const data = await planService.deletePlan(req.clinicId, req.user, req.params.planId, { oversight: OVERSIGHT_ROLES.includes(req.membership?.role) })
  await audit(req, 'plan.delete', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Treatment plan deleted', data })
}

export async function update(req, res) {
  const data = await planService.updatePlan(req.clinicId, req.user, req.params.planId, req.body, await clinicalScope(req))
  await audit(req, 'plan.update', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Treatment plan updated', data })
}
