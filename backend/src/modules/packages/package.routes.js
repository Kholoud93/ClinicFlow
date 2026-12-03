import { Router } from 'express'
import { BILLING_ROLES, CLINICAL_ROLES, CLINIC_ROLES, STAFF_MANAGE_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicFeature, requireClinicRoles } from '../../middleware/clinic-context.js'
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
  requireClinicRoles(...CLINIC_ROLES),
  validate(listPackagesSchema),
  asyncHandler(packageController.list),
)
packageRouter.post(
  '/',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(createPackageSchema),
  asyncHandler(packageController.create),
)
packageRouter.get(
  '/enrollments',
  requireClinicRoles(...CLINIC_ROLES),
  validate(listEnrollmentsSchema),
  asyncHandler(packageController.listEnrollments),
)
packageRouter.post(
  '/enrollments',
  requireClinicRoles(...BILLING_ROLES),
  validate(createEnrollmentSchema),
  asyncHandler(packageController.createEnrollment),
)
packageRouter.post(
  '/enrollments/:enrollmentId/use',
  requireClinicRoles(...CLINICAL_ROLES),
  validate(enrollmentIdSchema),
  asyncHandler(packageController.useEnrollment),
)
packageRouter.delete(
  '/enrollments/:enrollmentId',
  requireClinicRoles(...BILLING_ROLES),
  validate(enrollmentIdSchema),
  asyncHandler(packageController.removeEnrollment),
)
packageRouter.patch(
  '/:packageId',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(updatePackageSchema),
  asyncHandler(packageController.update),
)
packageRouter.delete(
  '/:packageId',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(packageIdSchema),
  asyncHandler(packageController.remove),
)
