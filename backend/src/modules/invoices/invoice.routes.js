import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireAreaAccess, requireClinicContext, requireClinicRoles, requirePermission } from '../../middleware/clinic-context.js'
import { CLINIC_ROLE } from '../../constants/roles.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as invoiceController from './invoice.controller.js'
import {
  createInvoiceSchema,
  invoiceFromAppointmentSchema,
  invoiceIdSchema,
  listInvoicesSchema,
  updateInvoiceSchema,
  voidInvoiceSchema,
} from './invoice.validation.js'

export const invoiceRouter = Router()

invoiceRouter.use(authenticate, requireClinicContext, requireAreaAccess('billing'))

invoiceRouter.get('/', validate(listInvoicesSchema), asyncHandler(invoiceController.list))
invoiceRouter.post('/', validate(createInvoiceSchema), asyncHandler(invoiceController.create))
invoiceRouter.get('/unbilled', asyncHandler(invoiceController.unbilled))
invoiceRouter.post('/from-appointment', validate(invoiceFromAppointmentSchema), asyncHandler(invoiceController.createFromAppointment))
invoiceRouter.get('/:invoiceId', validate(invoiceIdSchema), asyncHandler(invoiceController.getById))
invoiceRouter.patch('/:invoiceId', validate(updateInvoiceSchema), asyncHandler(invoiceController.update))
invoiceRouter.post(
  '/:invoiceId/void',
  requirePermission('billing.refund'),
  validate(voidInvoiceSchema),
  asyncHandler(invoiceController.voidInvoice),
)
invoiceRouter.delete('/:invoiceId', requirePermission('billing.refund'), validate(invoiceIdSchema), asyncHandler(invoiceController.remove))
// Only the owner or an admin wipes an invoice together with the money recorded on it.
invoiceRouter.delete(
  '/:invoiceId/with-payments',
  requireClinicRoles(CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN),
  validate(invoiceIdSchema),
  asyncHandler(invoiceController.removeWithPayments),
)
