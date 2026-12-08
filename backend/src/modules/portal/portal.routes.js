import { Router } from 'express'
import { keepDemoClinic } from '../demo/public-demo.js'
import rateLimit from 'express-rate-limit'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as portalController from './portal.controller.js'
import { detailsSchema, tokenSchema } from './portal.validation.js'

// Pages without sign-in: the waiting-room screen and the patient's own visit page.
export const portalRouter = Router()

const changes = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests', errors: [] },
})

portalRouter.get('/queue/:token', validate(tokenSchema), asyncHandler(portalController.queueDisplay))
portalRouter.get('/visits/:token', validate(tokenSchema), asyncHandler(portalController.getVisit))
portalRouter.post('/visits/:token/confirm', changes, validate(tokenSchema), asyncHandler(portalController.confirmVisit))
portalRouter.post('/visits/:token/cancel', changes, validate(tokenSchema), asyncHandler(portalController.cancelVisit))
portalRouter.patch('/visits/:token/details', changes, validate(detailsSchema), asyncHandler(portalController.updateDetails))

// Turning the waiting-room screen on or off is a clinic setting.
export const queueDisplayRouter = Router()
queueDisplayRouter.use(authenticate, requireClinicContext, requirePermission('settings.edit'), keepDemoClinic)
queueDisplayRouter.post('/', asyncHandler(portalController.createQueueDisplay))
queueDisplayRouter.delete('/', asyncHandler(portalController.removeQueueDisplay))
