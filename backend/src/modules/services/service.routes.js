import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as serviceController from './service.controller.js'
import { createServiceSchema, importServicesSchema, serviceIdSchema, updateServiceSchema } from './service.validation.js'

export const serviceRouter = Router()

serviceRouter.use(authenticate, requireClinicContext)

serviceRouter.get(
  '/',
  asyncHandler(serviceController.list),
)
serviceRouter.post(
  '/',
  requirePermission('catalog.edit'),
  validate(createServiceSchema),
  asyncHandler(serviceController.create),
)
serviceRouter.post(
  '/import',
  requirePermission('catalog.edit'),
  validate(importServicesSchema),
  asyncHandler(serviceController.importAll),
)
serviceRouter.patch(
  '/:serviceId',
  requirePermission('catalog.edit'),
  validate(updateServiceSchema),
  asyncHandler(serviceController.update),
)
serviceRouter.delete(
  '/:serviceId',
  requirePermission('catalog.edit'),
  validate(serviceIdSchema),
  asyncHandler(serviceController.remove),
)
