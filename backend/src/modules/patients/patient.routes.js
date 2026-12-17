import { Router } from 'express'
import { CLINIC_ROLE, MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as patientController from './patient.controller.js'
import {
  addConsentSchema,
  createPatientSchema,
  importPatientsSchema,
  exportLogSchema,
  listPatientsSchema,
  patientIdSchema,
  riskFlagSchema,
  specialDiscountSchema,
  updatePatientSchema,
  withdrawConsentSchema,
} from './patient.validation.js'

export const patientRouter = Router()

const canEdit = requirePermission('patients.edit')

patientRouter.use(authenticate, requireClinicContext, requirePermission('patients.view'))

patientRouter.get('/', validate(listPatientsSchema), asyncHandler(patientController.list))
patientRouter.post('/', canEdit, validate(createPatientSchema), asyncHandler(patientController.create))
// Bulk import of another system's patient list.
patientRouter.post(
  '/import',
  requirePermission('patients.import'),
  validate(importPatientsSchema),
  asyncHandler(patientController.importPatients),
)
// Exports are built in the browser from data the member can already see; this records that one happened.
patientRouter.post(
  '/export-log',
  requirePermission('patients.import'),
  validate(exportLogSchema),
  asyncHandler(patientController.exportLog),
)
patientRouter.get('/:patientId', validate(patientIdSchema), asyncHandler(patientController.getById))
patientRouter.patch('/:patientId', canEdit, validate(updatePatientSchema), asyncHandler(patientController.update))
patientRouter.delete('/:patientId', requirePermission('patients.delete'), validate(patientIdSchema), asyncHandler(patientController.remove))
patientRouter.post('/:patientId/consents', canEdit, validate(addConsentSchema), asyncHandler(patientController.addConsent))
patientRouter.post(
  '/:patientId/consents/:consentId/withdraw',
  canEdit,
  validate(withdrawConsentSchema),
  asyncHandler(patientController.withdrawConsent),
)
patientRouter.put(
  '/:patientId/risk-flag',
  requireClinicRoles(...MEDICAL_RECORD_ROLES),
  validate(riskFlagSchema),
  asyncHandler(patientController.setRiskFlag),
)
// Only the owner or an admin decides who gets a standing discount.
patientRouter.put(
  '/:patientId/special-discount',
  requireClinicRoles(CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN),
  validate(specialDiscountSchema),
  asyncHandler(patientController.setSpecialDiscount),
)
