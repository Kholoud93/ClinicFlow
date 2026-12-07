import express, { Router } from 'express'
import { MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import { FILE_MAX_BYTES, FILE_TYPES } from './patient-file.constants.js'
import * as controller from './patient-file.controller.js'
import { addFileSchema, fileIdSchema, listFilesSchema } from './patient-file.validation.js'

// Lab results, scans and reports are clinical data: the same people who read
// medical records, limited to their care team.
export const patientFileRouter = Router()

patientFileRouter.use(authenticate, requireClinicContext, requireClinicRoles(...MEDICAL_RECORD_ROLES))

patientFileRouter.get('/', validate(listFilesSchema), asyncHandler(controller.list))
patientFileRouter.post(
  '/',
  express.raw({ type: FILE_TYPES, limit: FILE_MAX_BYTES }),
  validate(addFileSchema),
  asyncHandler(controller.add),
)
patientFileRouter.get('/:fileId/content', validate(fileIdSchema), asyncHandler(controller.content))
patientFileRouter.delete('/:fileId', validate(fileIdSchema), asyncHandler(controller.remove))
