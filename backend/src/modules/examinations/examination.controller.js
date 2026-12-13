import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import * as exams from './examination.service.js'

async function context(req) {
  return { clinicId: req.clinicId, user: req.user, role: req.membership?.role, scope: await clinicalScope(req) }
}

export async function list(req, res) {
  const data = await exams.listExaminations(await context(req), req.query.patientId)
  await audit(req, 'examination.list', { patientId: req.query.patientId })
  return sendSuccess(res, { message: 'Examinations', data })
}

export async function create(req, res) {
  const data = await exams.createExamination(await context(req), req.body)
  await audit(req, 'examination.create', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Examination saved', data })
}

export async function update(req, res) {
  const data = await exams.updateExamination(await context(req), req.params.examinationId, req.body)
  await audit(req, 'examination.update', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Examination saved', data })
}

export async function remove(req, res) {
  const data = await exams.removeExamination(await context(req), req.params.examinationId)
  await audit(req, 'examination.delete', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Examination deleted', data })
}

export async function importAll(req, res) {
  const data = await exams.importExaminations(req, req.body)
  if (!req.body.dryRun && data.created > 0) await audit(req, 'examination.import')
  return sendSuccess(res, { status: req.body.dryRun ? 200 : 201, message: req.body.dryRun ? 'Import checked' : 'Examinations imported', data })
}
