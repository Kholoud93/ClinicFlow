import { Router } from 'express'
import { CLINIC_ROLE, MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicFeature, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as planController from './treatment-plan.controller.js'
import { createPlanSchema, listPlansSchema, planIdSchema, updatePlanSchema } from './treatment-plan.validation.js'

export const treatmentPlanRouter = Router()

treatmentPlanRouter.use(authenticate, requireClinicContext, requireClinicFeature('treatment-plans'))

treatmentPlanRouter.get(
  '/',
  requireClinicRoles(...MEDICAL_RECORD_ROLES),
  validate(listPlansSchema),
  asyncHandler(planController.list),
)
treatmentPlanRouter.post(
  '/',
  requireClinicRoles(CLINIC_ROLE.THERAPIST),
  validate(createPlanSchema),
  asyncHandler(planController.create),
)
treatmentPlanRouter.get(
  '/:planId',
  requireClinicRoles(...MEDICAL_RECORD_ROLES),
  validate(planIdSchema),
  asyncHandler(planController.getById),
)
treatmentPlanRouter.patch(
  '/:planId',
  requireClinicRoles(CLINIC_ROLE.THERAPIST),
  validate(updatePlanSchema),
  asyncHandler(planController.update),
)
treatmentPlanRouter.delete(
  '/:planId',
  requireClinicRoles(CLINIC_ROLE.THERAPIST),
  validate(planIdSchema),
  asyncHandler(planController.remove),
)
