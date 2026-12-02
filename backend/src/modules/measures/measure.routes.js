import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as measureController from './measure.controller.js'
import {
  createRequestSchema,
  listRequestsSchema,
  listResponsesSchema,
  recordResponseSchema,
  requestIdSchema,
  responseIdSchema,
  submitPublicSchema,
  tokenSchema,
} from './measure.validation.js'

export const measureRouter = Router()

measureRouter.use(authenticate, requireClinicContext, requireClinicRoles(...MEDICAL_RECORD_ROLES))

measureRouter.get('/', validate(listResponsesSchema), asyncHandler(measureController.list))
measureRouter.post('/', validate(recordResponseSchema), asyncHandler(measureController.create))
measureRouter.get('/requests', validate(listRequestsSchema), asyncHandler(measureController.listRequests))
measureRouter.post('/requests', validate(createRequestSchema), asyncHandler(measureController.createRequest))
measureRouter.post('/requests/:requestId/cancel', validate(requestIdSchema), asyncHandler(measureController.cancelRequest))
measureRouter.get('/:responseId', validate(responseIdSchema), asyncHandler(measureController.getById))

// Patients fill questionnaires from a link, without signing in.
export const publicMeasureRouter = Router()

const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests', errors: [] },
})

publicMeasureRouter.use(publicLimiter)
publicMeasureRouter.get('/:token', validate(tokenSchema), asyncHandler(measureController.getPublic))
publicMeasureRouter.post('/:token', validate(submitPublicSchema), asyncHandler(measureController.submitPublic))
