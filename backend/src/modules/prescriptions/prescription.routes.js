import { Router } from 'express'
import { CLINIC_ROLE, MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicFeature, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as prescriptionController from './prescription.controller.js'
import {
  cancelPrescriptionSchema,
  createPrescriptionSchema,
  listPrescriptionsSchema,
  prescriptionIdSchema,
} from './prescription.validation.js'

export const prescriptionRouter = Router()

prescriptionRouter.use(authenticate, requireClinicContext, requireClinicFeature('prescriptions'))

prescriptionRouter.get(
  '/',
  requireClinicRoles(...MEDICAL_RECORD_ROLES),
  validate(listPrescriptionsSchema),
  asyncHandler(prescriptionController.list),
)
prescriptionRouter.get(
  '/:prescriptionId',
  requireClinicRoles(...MEDICAL_RECORD_ROLES),
  validate(prescriptionIdSchema),
  asyncHandler(prescriptionController.getById),
)
// Prescribing is limited to psychiatrists, whatever other role a user has.
prescriptionRouter.post(
  '/',
  requireClinicRoles(CLINIC_ROLE.PSYCHIATRIST),
  validate(createPrescriptionSchema),
  asyncHandler(prescriptionController.create),
)
prescriptionRouter.delete(
  '/:prescriptionId',
  requireClinicRoles(CLINIC_ROLE.PSYCHIATRIST),
  validate(prescriptionIdSchema),
  asyncHandler(prescriptionController.remove),
)
prescriptionRouter.post(
  '/:prescriptionId/cancel',
  requireClinicRoles(CLINIC_ROLE.PSYCHIATRIST),
  validate(cancelPrescriptionSchema),
  asyncHandler(prescriptionController.cancel),
)
