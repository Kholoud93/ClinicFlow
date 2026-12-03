import { Router } from 'express'
import { MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as medicalRecordController from './medical-record.controller.js'
import {
  addendumSchema,
  createRecordSchema,
  listRecordsSchema,
  recordIdSchema,
  updateRecordSchema,
} from './medical-record.validation.js'

export const medicalRecordRouter = Router()

medicalRecordRouter.use(authenticate, requireClinicContext, requireClinicRoles(...MEDICAL_RECORD_ROLES))

medicalRecordRouter.get('/', validate(listRecordsSchema), asyncHandler(medicalRecordController.list))
medicalRecordRouter.post('/', validate(createRecordSchema), asyncHandler(medicalRecordController.create))
medicalRecordRouter.get('/:recordId', validate(recordIdSchema), asyncHandler(medicalRecordController.getById))
medicalRecordRouter.patch('/:recordId', validate(updateRecordSchema), asyncHandler(medicalRecordController.update))
medicalRecordRouter.post('/:recordId/sign', validate(recordIdSchema), asyncHandler(medicalRecordController.sign))
medicalRecordRouter.post('/:recordId/addenda', validate(addendumSchema), asyncHandler(medicalRecordController.addAddendum))
medicalRecordRouter.delete('/:recordId', validate(recordIdSchema), asyncHandler(medicalRecordController.remove))
