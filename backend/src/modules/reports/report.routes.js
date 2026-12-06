import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as reportController from './report.controller.js'
import { daySummarySchema, summarySchema } from './report.validation.js'

export const reportRouter = Router()

reportRouter.use(authenticate, requireClinicContext)

// Every member sees the home page; what it contains depends on their role.
reportRouter.get('/dashboard', asyncHandler(reportController.dashboard))

// The owner's end-of-day summary, money included.
reportRouter.get(
  '/day-summary',
  requirePermission('finance.view'),
  validate(daySummarySchema),
  asyncHandler(reportController.daySummary),
)

// Clinic-wide revenue and activity.
reportRouter.get(
  '/summary',
  requirePermission('finance.view'),
  validate(summarySchema),
  asyncHandler(reportController.summary),
)
