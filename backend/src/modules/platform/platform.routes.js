import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requirePlatformAdmin } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import { clinicIdParamSchema, platformStatusSchema } from '../clinics/clinic.validation.js'
import * as platformController from './platform.controller.js'
import {
  createPlatformClinicSchema,
  listPlatformClinicsSchema,
  updatePlatformClinicSchema,
} from './platform.validation.js'

export const platformRouter = Router()

platformRouter.use(authenticate, requirePlatformAdmin)

platformRouter.get('/stats', asyncHandler(platformController.stats))
platformRouter.get(
  '/clinics',
  validate(listPlatformClinicsSchema),
  asyncHandler(platformController.listClinics),
)
platformRouter.post(
  '/clinics',
  validate(createPlatformClinicSchema),
  asyncHandler(platformController.createClinic),
)
platformRouter.get(
  '/clinics/:clinicId',
  validate(clinicIdParamSchema),
  asyncHandler(platformController.getClinic),
)
platformRouter.patch(
  '/clinics/:clinicId',
  validate(updatePlatformClinicSchema),
  asyncHandler(platformController.updateClinic),
)
platformRouter.patch(
  '/clinics/:clinicId/status',
  validate(platformStatusSchema),
  asyncHandler(platformController.updateStatus),
)
platformRouter.delete(
  '/clinics/:clinicId',
  validate(clinicIdParamSchema),
  asyncHandler(platformController.removeClinic),
)
