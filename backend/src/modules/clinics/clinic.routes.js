import { Router } from 'express'
import { CLINIC_ROLE } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as clinicController from './clinic.controller.js'
import { createClinicSchema, updateClinicSchema } from './clinic.validation.js'

export const clinicRouter = Router()

clinicRouter.use(authenticate)

clinicRouter.post('/', validate(createClinicSchema), asyncHandler(clinicController.create))
clinicRouter.get('/current', requireClinicContext, asyncHandler(clinicController.getCurrent))
clinicRouter.get('/current/settings', requireClinicContext, asyncHandler(clinicController.getSettings))
clinicRouter.patch(
  '/current',
  requireClinicContext,
  requireClinicRoles(CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN),
  validate(updateClinicSchema),
  asyncHandler(clinicController.updateCurrent),
)
