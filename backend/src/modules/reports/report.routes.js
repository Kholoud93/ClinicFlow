import { Router } from 'express'
import { CLINIC_ROLE, CLINIC_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as reportController from './report.controller.js'
import { summarySchema } from './report.validation.js'

export const reportRouter = Router()

reportRouter.use(authenticate, requireClinicContext)

// Every member sees the home page; what it contains depends on their role.
reportRouter.get('/dashboard', requireClinicRoles(...CLINIC_ROLES), asyncHandler(reportController.dashboard))

// Clinic-wide revenue and activity: owners, admins and the accountant.
reportRouter.get(
  '/summary',
  requireClinicRoles(CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN, CLINIC_ROLE.ACCOUNTANT),
  validate(summarySchema),
  asyncHandler(reportController.summary),
)
