import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import { sendSuccess } from '../../utils/response.js'
import { OVERSIGHT_ROLES } from '../clinical-access/clinical-access.js'
import { listAuditLogs } from './audit-log.service.js'
import { listAuditLogsSchema } from './audit-log.validation.js'

export const auditLogRouter = Router()

auditLogRouter.use(authenticate, requireClinicContext, requireClinicRoles(...OVERSIGHT_ROLES))

auditLogRouter.get(
  '/',
  validate(listAuditLogsSchema),
  asyncHandler(async (req, res) => {
    const result = await listAuditLogs(req.clinicId, req.query)
    return sendSuccess(res, { message: 'Audit log retrieved', data: result.items, meta: result.meta })
  }),
)
