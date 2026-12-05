import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requirePermission } from '../../middleware/clinic-context.js'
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

specialtyRouter.get('/', asyncHandler(specialtyController.list))
specialtyRouter.post(
  '/',
  requirePermission('catalog.edit'),
  validate(createSpecialtySchema),
  asyncHandler(specialtyController.create),
)
specialtyRouter.patch(
  '/:specialtyId',
  requirePermission('catalog.edit'),
  validate(updateSpecialtySchema),
  asyncHandler(specialtyController.update),
)
specialtyRouter.delete(
  '/:specialtyId',
  requirePermission('catalog.edit'),
  validate(specialtyIdSchema),
  asyncHandler(specialtyController.remove),
)
