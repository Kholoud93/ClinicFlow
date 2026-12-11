import { Router } from 'express'
import { CLINIC_TYPE } from '../../constants/clinic-types.js'
import { CLINIC_ROLE, MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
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

// Who may prescribe: in a mental-health clinic, psychiatrists (not therapists), and an
// owner or admin who is a psychiatrist there; in a general clinic, doctors, and an owner
// or admin who also sees patients there. The service then checks the signed-in user's
// own clinician profile, so an owner whose profile is in therapy still can't prescribe.
const PRESCRIBING_ROLES = {
  [CLINIC_TYPE.MENTAL_HEALTH]: [CLINIC_ROLE.PSYCHIATRIST, CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN],
  [CLINIC_TYPE.GENERAL]: [CLINIC_ROLE.DOCTOR, CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN],
}
export function requirePrescribingRole(req, _res, next) {
  const roles = PRESCRIBING_ROLES[req.clinic.type] ?? PRESCRIBING_ROLES[CLINIC_TYPE.MENTAL_HEALTH]
  if (!req.membership || !roles.includes(req.membership.role)) {
    next(new ApiError(403, 'Insufficient clinic permissions'))
    return
  }
  next()
}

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
prescriptionRouter.post(
  '/',
  requirePrescribingRole,
  validate(createPrescriptionSchema),
  asyncHandler(prescriptionController.create),
)
prescriptionRouter.delete(
  '/:prescriptionId',
  requirePrescribingRole,
  validate(prescriptionIdSchema),
  asyncHandler(prescriptionController.remove),
)
prescriptionRouter.post(
  '/:prescriptionId/cancel',
  requirePrescribingRole,
  validate(cancelPrescriptionSchema),
  asyncHandler(prescriptionController.cancel),
)
