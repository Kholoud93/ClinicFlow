import { Router } from 'express'
import { BILLING_ROLES, FINANCE_REPORT_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as invoiceController from './invoice.controller.js'
import {
  createInvoiceSchema,
  invoiceFromAppointmentSchema,
  invoiceIdSchema,
  listInvoicesSchema,
  updateInvoiceSchema,
} from './invoice.validation.js'

export const invoiceRouter = Router()

invoiceRouter.use(authenticate, requireClinicContext, requireClinicRoles(...BILLING_ROLES))

invoiceRouter.get('/', validate(listInvoicesSchema), asyncHandler(invoiceController.list))
invoiceRouter.post('/', validate(createInvoiceSchema), asyncHandler(invoiceController.create))
invoiceRouter.get('/unbilled', asyncHandler(invoiceController.unbilled))
invoiceRouter.post('/from-appointment', validate(invoiceFromAppointmentSchema), asyncHandler(invoiceController.createFromAppointment))
invoiceRouter.get('/:invoiceId', validate(invoiceIdSchema), asyncHandler(invoiceController.getById))
invoiceRouter.patch('/:invoiceId', validate(updateInvoiceSchema), asyncHandler(invoiceController.update))
invoiceRouter.delete('/:invoiceId', requireClinicRoles(...FINANCE_REPORT_ROLES), validate(invoiceIdSchema), asyncHandler(invoiceController.remove))
