import express, { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { STAFF_MANAGE_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as controller from './job-application.controller.js'
import { CV_MAX_BYTES, CV_TYPES } from './job-application.model.js'
import { applicationIdSchema, applicationStatusSchema, applySchema } from './job-application.validation.js'

// Anyone can apply from the site, a few times an hour from one address.
const applyLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many applications, try again later', errors: [] },
})

export const publicApplicationRouter = Router()
publicApplicationRouter.post(
  '/clinics/:slug/applications',
  applyLimit,
  express.raw({ type: CV_TYPES, limit: CV_MAX_BYTES }),
  validate(applySchema),
  asyncHandler(controller.apply),
)

// Only the owner and the clinic's admins read the applications.
export const jobApplicationRouter = Router()
jobApplicationRouter.use(authenticate, requireClinicContext, requireClinicRoles(...STAFF_MANAGE_ROLES))
jobApplicationRouter.get('/', asyncHandler(controller.list))
jobApplicationRouter.get('/:applicationId/cv', validate(applicationIdSchema), asyncHandler(controller.cv))
jobApplicationRouter.patch('/:applicationId/status', validate(applicationStatusSchema), asyncHandler(controller.status))
jobApplicationRouter.delete('/:applicationId', validate(applicationIdSchema), asyncHandler(controller.remove))
