import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as doctorController from './doctor.controller.js'
import {
  createDoctorSchema,
  doctorIdSchema,
  importDoctorsSchema,
  listDoctorsSchema,
  updateDoctorSchema,
} from './doctor.validation.js'

export const doctorRouter = Router()

doctorRouter.use(authenticate, requireClinicContext)

// The signed-in user's own clinician profile, or null for non-clinicians.
doctorRouter.get('/me', asyncHandler(doctorController.me))

doctorRouter.get('/', validate(listDoctorsSchema), asyncHandler(doctorController.list))
doctorRouter.post(
  '/',
  requirePermission('catalog.edit'),
  validate(createDoctorSchema),
  asyncHandler(doctorController.create),
)
// A clinician list from another system, checked first (dryRun) and then added.
doctorRouter.post(
  '/import',
  requirePermission('catalog.edit'),
  validate(importDoctorsSchema),
  asyncHandler(doctorController.importList),
)
doctorRouter.get(
  '/:doctorId',
  validate(doctorIdSchema),
  asyncHandler(doctorController.getById),
)
doctorRouter.patch(
  '/:doctorId',
  requirePermission('catalog.edit'),
  validate(updateDoctorSchema),
  asyncHandler(doctorController.update),
)
doctorRouter.delete(
  '/:doctorId',
  requirePermission('catalog.edit'),
  validate(doctorIdSchema),
  asyncHandler(doctorController.remove),
)
