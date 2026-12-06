import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import * as assistant from './ai-assistant.service.js'

export async function status(req, res) {
  const data = { ...assistant.assistantStatus(req.clinic), ...(await assistant.usageThisMonth(req.clinic)) }
  return sendSuccess(res, { message: 'AI assistant', data })
}

export async function visitNote(req, res) {
  const data = await assistant.draftVisitNote({ clinic: req.clinic, scope: await clinicalScope(req) }, req.body)
  await audit(req, 'ai.visit-note', { patientId: req.body.patientId ?? null })
  return sendSuccess(res, { message: 'Draft ready', data })
}
