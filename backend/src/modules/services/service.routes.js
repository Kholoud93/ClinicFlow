import { Router } from 'express'
import { CLINIC_ROLE, STAFF_MANAGE_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as serviceController from './service.controller.js'
import { createServiceSchema, serviceIdSchema, updateServiceSchema } from './service.validation.js'

export const serviceRouter = Router()

serviceRouter.use(authenticate, requireClinicContext)

serviceRouter.get(
  '/',
  requireClinicRoles(
    CLINIC_ROLE.OWNER,
    CLINIC_ROLE.ADMIN,
    CLINIC_ROLE.PSYCHIATRIST,
    CLINIC_ROLE.THERAPIST,
    CLINIC_ROLE.RECEPTIONIST,
    CLINIC_ROLE.ACCOUNTANT,
  ),
  asyncHandler(serviceController.list),
)
serviceRouter.post(
  '/',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(createServiceSchema),
  asyncHandler(serviceController.create),
)
serviceRouter.patch(
  '/:serviceId',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(updateServiceSchema),
  asyncHandler(serviceController.update),
)
serviceRouter.delete(
  '/:serviceId',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(serviceIdSchema),
  asyncHandler(serviceController.remove),
)
