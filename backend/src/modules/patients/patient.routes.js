import { Router } from 'express'
import { CLINICAL_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as patientController from './patient.controller.js'
import {
  createPatientSchema,
  listPatientsSchema,
  patientIdSchema,
  updatePatientSchema,
} from './patient.validation.js'

export const patientRouter = Router()

patientRouter.use(authenticate, requireClinicContext, requireClinicRoles(...CLINICAL_ROLES))

patientRouter.get('/', validate(listPatientsSchema), asyncHandler(patientController.list))
patientRouter.post('/', validate(createPatientSchema), asyncHandler(patientController.create))
patientRouter.get('/:patientId', validate(patientIdSchema), asyncHandler(patientController.getById))
patientRouter.patch('/:patientId', validate(updatePatientSchema), asyncHandler(patientController.update))
