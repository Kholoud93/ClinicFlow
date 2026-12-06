import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as controller from './ai-assistant.controller.js'
import { visitNoteSchema } from './ai-assistant.validation.js'

export const aiAssistantRouter = Router()

// Each draft costs money: a few per minute is plenty for one person.
const draftLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user._id),
  message: { success: false, message: 'Too many drafts, wait a minute', errors: [] },
})

aiAssistantRouter.use(authenticate, requireClinicContext, requireClinicRoles(...MEDICAL_RECORD_ROLES))
aiAssistantRouter.get('/', asyncHandler(controller.status))
aiAssistantRouter.post('/visit-note', draftLimiter, validate(visitNoteSchema), asyncHandler(controller.visitNote))
