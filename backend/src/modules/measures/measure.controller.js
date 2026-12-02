import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import * as measureService from './measure.service.js'

async function context(req) {
  return { clinicId: req.clinicId, user: req.user, scope: await clinicalScope(req) }
}

export async function create(req, res) {
  const data = await measureService.recordResponse(await context(req), req.body)
  await audit(req, 'measure.create', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Questionnaire saved', data })
}

export async function list(req, res) {
  const data = await measureService.listResponses(await context(req), req.query)
  if (req.query.patientId) {
    await audit(req, 'measure.list', { patientId: req.query.patientId })
  }
  return sendSuccess(res, { message: 'Questionnaires retrieved', data })
}

export async function getById(req, res) {
  const data = await measureService.getResponse(await context(req), req.params.responseId)
  await audit(req, 'measure.view', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Questionnaire details', data })
}

export async function createRequest(req, res) {
  const data = await measureService.createRequest(await context(req), req.body)
  await audit(req, 'measure.request', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Questionnaire link created', data })
}

export async function listRequests(req, res) {
  const data = await measureService.listRequests(await context(req), req.query.patientId)
  return sendSuccess(res, { message: 'Questionnaire links', data })
}

export async function cancelRequest(req, res) {
  const data = await measureService.cancelRequest(await context(req), req.params.requestId)
  return sendSuccess(res, { message: 'Questionnaire link cancelled', data })
}

export async function getPublic(req, res) {
  const data = await measureService.getPublicRequest(req.params.token)
  return sendSuccess(res, { message: 'Questionnaires', data })
}

export async function submitPublic(req, res) {
  const data = await measureService.submitPublicRequest(req.params.token, req.body)
  return sendSuccess(res, { status: 201, message: 'Thank you, your answers were sent', data })
}
