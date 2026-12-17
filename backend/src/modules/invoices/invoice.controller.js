import { sendSuccess } from '../../utils/response.js'
import * as invoiceService from './invoice.service.js'

// Discounts are the owner's call alone.
const discountRights = (req) => ({ canDiscount: ['owner', 'admin'].includes(req.membership?.role) })

export async function create(req, res) {
  const data = await invoiceService.createInvoice(req.clinicId, req.body, discountRights(req))
  return sendSuccess(res, { status: 201, message: 'Invoice created successfully', data })
}

export async function list(req, res) {
  const result = await invoiceService.listInvoices(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Invoices retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await invoiceService.getInvoice(req.clinicId, req.params.invoiceId)
  return sendSuccess(res, { message: 'Invoice details', data })
}

export async function remove(req, res) {
  const data = await invoiceService.deleteInvoice(req.clinicId, req.params.invoiceId)
  return sendSuccess(res, { message: 'Invoice deleted', data })
}

export async function removeWithPayments(req, res) {
  const data = await invoiceService.deleteInvoiceWithPayments(req.clinicId, req.params.invoiceId)
  return sendSuccess(res, { message: 'Invoice and its payments deleted', data })
}

export async function update(req, res) {
  const data = await invoiceService.updateInvoice(req.clinicId, req.params.invoiceId, req.body, discountRights(req))
  return sendSuccess(res, { message: 'Invoice updated successfully', data })
}

export async function createFromAppointment(req, res) {
  const data = await invoiceService.createInvoiceForAppointment(req.clinic, req.body.appointmentId)
  return sendSuccess(res, { status: 201, message: 'Invoice created successfully', data })
}

export async function unbilled(req, res) {
  const data = await invoiceService.listUnbilled(req.clinicId)
  return sendSuccess(res, { message: 'Sessions waiting to be invoiced', data })
}

export async function voidInvoice(req, res) {
  const data = await invoiceService.voidInvoice(req.clinicId, req.params.invoiceId, req.body.reason)
  return sendSuccess(res, { message: 'Invoice cancelled', data })
}
