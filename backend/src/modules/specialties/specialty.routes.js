import { Router } from 'express'
import { STAFF_MANAGE_ROLES, CLINICAL_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as specialtyController from './specialty.controller.js'
import {
  createSpecialtySchema,
  specialtyIdSchema,
  updateSpecialtySchema,
} from './specialty.validation.js'

export const specialtyRouter = Router()

specialtyRouter.use(authenticate, requireClinicContext)

specialtyRouter.get('/', requireClinicRoles(...CLINICAL_ROLES), asyncHandler(specialtyController.list))
specialtyRouter.post(
  '/',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(createSpecialtySchema),
  asyncHandler(specialtyController.create),
)
specialtyRouter.patch(
  '/:specialtyId',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(updateSpecialtySchema),
  asyncHandler(specialtyController.update),
)
specialtyRouter.delete(
  '/:specialtyId',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(specialtyIdSchema),
  asyncHandler(specialtyController.remove),
)
