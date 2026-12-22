import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as financeController from './finance.controller.js'
import {
  createExpenseSchema,
  earningsSchema,
  earningSessionsSchema,
  expenseIdSchema,
  onlineShareSchema,
  periodSchema,
  shareSchema,
  staffCutsSchema,
  updateExpenseSchema,
  yearSchema,
} from './finance.validation.js'

export const financeRouter = Router()

// Expenses, profit and clinicians' pay. Seeing them needs finance.view;
// changing expenses or pay shares also needs finance.edit.
financeRouter.use(authenticate, requireClinicContext)

// A clinician's own sessions and pay; needs no finance rights, only a clinician profile.
financeRouter.get('/mine', validate(earningsSchema), asyncHandler(financeController.mine))

financeRouter.use(requirePermission('finance.view'))

financeRouter.get('/expenses', validate(periodSchema), asyncHandler(financeController.listExpenses))
financeRouter.post('/expenses', requirePermission('finance.edit'), validate(createExpenseSchema), asyncHandler(financeController.createExpense))
financeRouter.patch('/expenses/:expenseId', requirePermission('finance.edit'), validate(updateExpenseSchema), asyncHandler(financeController.updateExpense))
financeRouter.delete('/expenses/:expenseId', requirePermission('finance.edit'), validate(expenseIdSchema), asyncHandler(financeController.deleteExpense))
financeRouter.get('/profit', validate(periodSchema), asyncHandler(financeController.profit))
financeRouter.get('/usd', validate(periodSchema), asyncHandler(financeController.usd))
financeRouter.get('/yearly', validate(yearSchema), asyncHandler(financeController.yearly))
financeRouter.get('/earnings', validate(earningsSchema), asyncHandler(financeController.earnings))
financeRouter.get('/earnings/sessions', validate(earningSessionsSchema), asyncHandler(financeController.earningSessions))
financeRouter.put('/shares/:doctorId', requirePermission('finance.edit'), validate(shareSchema), asyncHandler(financeController.setShare))
financeRouter.put('/shares/:doctorId/online', requirePermission('finance.edit'), validate(onlineShareSchema), asyncHandler(financeController.setOnlineShare))
financeRouter.get('/staff-cuts', asyncHandler(financeController.staffCuts))
financeRouter.put('/staff-cuts', requirePermission('finance.edit'), validate(staffCutsSchema), asyncHandler(financeController.setStaffCuts))
