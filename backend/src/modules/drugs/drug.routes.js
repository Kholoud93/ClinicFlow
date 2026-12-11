import { Router } from 'express'
import { MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicFeature, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import { requirePrescribingRole } from '../prescriptions/prescription.routes.js'
import * as drugController from './drug.controller.js'
import { createDrugSchema, drugIdSchema, updateDrugSchema } from './drug.validation.js'

// The clinic's drug list: clinicians read it; those who prescribe keep it.
export const drugRouter = Router()

drugRouter.use(authenticate, requireClinicContext, requireClinicFeature('prescriptions'))

drugRouter.get('/', requireClinicRoles(...MEDICAL_RECORD_ROLES), asyncHandler(drugController.list))
drugRouter.post('/', requirePrescribingRole, validate(createDrugSchema), asyncHandler(drugController.create))
drugRouter.patch('/:drugId', requirePrescribingRole, validate(updateDrugSchema), asyncHandler(drugController.update))
drugRouter.delete('/:drugId', requirePrescribingRole, validate(drugIdSchema), asyncHandler(drugController.remove))
