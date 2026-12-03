import { Router } from 'express'
import { CLINICAL_ROLES, STAFF_MANAGE_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as doctorController from './doctor.controller.js'
import {
  createDoctorSchema,
  doctorIdSchema,
  listDoctorsSchema,
  updateDoctorSchema,
} from './doctor.validation.js'

export const doctorRouter = Router()

doctorRouter.use(authenticate, requireClinicContext)

// The signed-in user's own clinician profile, or null for non-clinicians.
doctorRouter.get('/me', asyncHandler(doctorController.me))

doctorRouter.get('/', requireClinicRoles(...CLINICAL_ROLES), validate(listDoctorsSchema), asyncHandler(doctorController.list))
doctorRouter.post(
  '/',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(createDoctorSchema),
  asyncHandler(doctorController.create),
)
doctorRouter.get(
  '/:doctorId',
  requireClinicRoles(...CLINICAL_ROLES),
  validate(doctorIdSchema),
  asyncHandler(doctorController.getById),
)
doctorRouter.patch(
  '/:doctorId',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(updateDoctorSchema),
  asyncHandler(doctorController.update),
)
doctorRouter.delete(
  '/:doctorId',
  requireClinicRoles(...STAFF_MANAGE_ROLES),
  validate(doctorIdSchema),
  asyncHandler(doctorController.remove),
)
