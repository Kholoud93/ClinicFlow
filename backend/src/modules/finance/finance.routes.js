import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as financeController from './finance.controller.js'
import { createExpenseSchema, expenseIdSchema, periodSchema, shareSchema, updateExpenseSchema, yearSchema } from './finance.validation.js'

export const financeRouter = Router()

// Expenses, profit and clinicians' pay.
financeRouter.use(authenticate, requireClinicContext, requirePermission('finance.view'))

financeRouter.get('/expenses', validate(periodSchema), asyncHandler(financeController.listExpenses))
financeRouter.post('/expenses', validate(createExpenseSchema), asyncHandler(financeController.createExpense))
financeRouter.patch('/expenses/:expenseId', validate(updateExpenseSchema), asyncHandler(financeController.updateExpense))
financeRouter.delete('/expenses/:expenseId', validate(expenseIdSchema), asyncHandler(financeController.deleteExpense))
financeRouter.get('/profit', validate(periodSchema), asyncHandler(financeController.profit))
financeRouter.get('/yearly', validate(yearSchema), asyncHandler(financeController.yearly))
financeRouter.get('/earnings', validate(periodSchema), asyncHandler(financeController.earnings))
financeRouter.put('/shares/:doctorId', validate(shareSchema), asyncHandler(financeController.setShare))
