import { Router } from 'express'
import { MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as medicalRecordController from './medical-record.controller.js'
import {
  addendumSchema,
  createRecordSchema,
  importRecordsSchema,
  listRecordsSchema,
  recordIdSchema,
  updateRecordSchema,
} from './medical-record.validation.js'

export const medicalRecordRouter = Router()

medicalRecordRouter.use(authenticate, requireClinicContext, requireClinicRoles(...MEDICAL_RECORD_ROLES))

// Notes from another system, matched to patients by file number or phone.
medicalRecordRouter.post('/import', requirePermission('patients.import'), validate(importRecordsSchema), asyncHandler(medicalRecordController.importNotes))
medicalRecordRouter.get('/', validate(listRecordsSchema), asyncHandler(medicalRecordController.list))
medicalRecordRouter.post('/', validate(createRecordSchema), asyncHandler(medicalRecordController.create))
medicalRecordRouter.get('/:recordId', validate(recordIdSchema), asyncHandler(medicalRecordController.getById))
medicalRecordRouter.patch('/:recordId', validate(updateRecordSchema), asyncHandler(medicalRecordController.update))
medicalRecordRouter.delete('/:recordId', validate(recordIdSchema), asyncHandler(medicalRecordController.remove))
medicalRecordRouter.post('/:recordId/sign', validate(recordIdSchema), asyncHandler(medicalRecordController.sign))
medicalRecordRouter.post('/:recordId/addenda', validate(addendumSchema), asyncHandler(medicalRecordController.addAddendum))
