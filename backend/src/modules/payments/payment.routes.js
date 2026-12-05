import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireAreaAccess, requireClinicContext, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as paymentController from './payment.controller.js'
import {
  balanceEntrySchema,
  balanceSchema,
  createPaymentSchema,
  listPaymentsSchema,
  paymentIdSchema,
  refundPaymentSchema,
} from './payment.validation.js'

export const paymentRouter = Router()

paymentRouter.use(authenticate, requireClinicContext, requireAreaAccess('billing'))

// A patient's prepaid balance. Declared before '/:paymentId' so 'balances' is not read as an id.
paymentRouter.get('/balances/:patientId', validate(balanceSchema), asyncHandler(paymentController.balance))
paymentRouter.post('/balances/:patientId/deposit', validate(balanceEntrySchema), asyncHandler(paymentController.deposit))
paymentRouter.post(
  '/balances/:patientId/withdraw',
  requirePermission('billing.refund'),
  validate(balanceEntrySchema),
  asyncHandler(paymentController.withdraw),
)

paymentRouter.get('/', validate(listPaymentsSchema), asyncHandler(paymentController.list))
paymentRouter.post('/', validate(createPaymentSchema), asyncHandler(paymentController.create))
paymentRouter.get('/:paymentId', validate(paymentIdSchema), asyncHandler(paymentController.getById))
paymentRouter.post(
  '/:paymentId/refund',
  requirePermission('billing.refund'),
  validate(refundPaymentSchema),
  asyncHandler(paymentController.refund),
)
paymentRouter.delete('/:paymentId', requirePermission('billing.refund'), validate(paymentIdSchema), asyncHandler(paymentController.remove))
