import { Router } from 'express'
import { MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as controller from './examination.controller.js'
import {
  createExaminationSchema,
  examinationIdSchema,
  importExaminationsSchema,
  listExaminationsSchema,
  updateExaminationSchema,
} from './examination.validation.js'

// Examinations are clinical data: the same people who read medical records, limited to their care team.
export const examinationRouter = Router()

examinationRouter.use(authenticate, requireClinicContext, requireClinicRoles(...MEDICAL_RECORD_ROLES))

examinationRouter.post('/import', requirePermission('patients.import'), validate(importExaminationsSchema), asyncHandler(controller.importAll))
examinationRouter.get('/', validate(listExaminationsSchema), asyncHandler(controller.list))
examinationRouter.post('/', validate(createExaminationSchema), asyncHandler(controller.create))
examinationRouter.patch('/:examinationId', validate(updateExaminationSchema), asyncHandler(controller.update))
examinationRouter.delete('/:examinationId', validate(examinationIdSchema), asyncHandler(controller.remove))
