import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import { listScreenings } from './screening.service.js'

export async function list(req, res) {
  const data = await listScreenings({ clinicId: req.clinicId, scope: await clinicalScope(req) }, req.query.patientId)
  await audit(req, 'screening.list', { patientId: req.query.patientId })
  return sendSuccess(res, { message: 'Screenings', data })
}
