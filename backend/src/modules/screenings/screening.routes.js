import { Router } from 'express'
import { MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as controller from './screening.controller.js'
import { listScreeningsSchema } from './screening.validation.js'

// Site tests are clinical answers: the people who read medical records, limited to their care team.
export const screeningRouter = Router()

screeningRouter.use(authenticate, requireClinicContext, requireClinicRoles(...MEDICAL_RECORD_ROLES))
screeningRouter.get('/', validate(listScreeningsSchema), asyncHandler(controller.list))
