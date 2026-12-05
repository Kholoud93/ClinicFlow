import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicFeature, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as packageController from './package.controller.js'
import {
  createEnrollmentSchema,
  createPackageSchema,
  enrollmentIdSchema,
  listEnrollmentsSchema,
  listPackagesSchema,
  packageIdSchema,
  updatePackageSchema,
} from './package.validation.js'

export const packageRouter = Router()

packageRouter.use(authenticate, requireClinicContext, requireClinicFeature('packages'))

packageRouter.get(
  '/',
  validate(listPackagesSchema),
  asyncHandler(packageController.list),
)
packageRouter.post(
  '/',
  requirePermission('catalog.edit'),
  validate(createPackageSchema),
  asyncHandler(packageController.create),
)
packageRouter.get(
  '/enrollments',
  validate(listEnrollmentsSchema),
  asyncHandler(packageController.listEnrollments),
)
packageRouter.post(
  '/enrollments',
  requirePermission('billing.edit'),
  validate(createEnrollmentSchema),
  asyncHandler(packageController.createEnrollment),
)
packageRouter.post(
  '/enrollments/:enrollmentId/use',
  requirePermission('appointments.edit'),
  validate(enrollmentIdSchema),
  asyncHandler(packageController.useEnrollment),
)
packageRouter.delete(
  '/enrollments/:enrollmentId',
  requirePermission('billing.edit'),
  validate(enrollmentIdSchema),
  asyncHandler(packageController.removeEnrollment),
)
packageRouter.patch(
  '/:packageId',
  requirePermission('catalog.edit'),
  validate(updatePackageSchema),
  asyncHandler(packageController.update),
)
packageRouter.delete(
  '/:packageId',
  requirePermission('catalog.edit'),
  validate(packageIdSchema),
  asyncHandler(packageController.remove),
)
