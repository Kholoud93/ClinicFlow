import { INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Invoice } from '../invoices/invoice.model.js'
import { Payment } from './payment.model.js'

async function refreshInvoiceStatus(clinicId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice) {
    return
  }
  const payments = await Payment.find({ clinicId, invoiceId })
  const paid = payments.reduce((sum, item) => sum + item.amount, 0)
  const total = invoice.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)

  if (paid <= 0) {
    invoice.status = INVOICE_STATUS.OPEN
  } else if (paid >= total) {
    invoice.status = INVOICE_STATUS.PAID
  } else {
    invoice.status = INVOICE_STATUS.PARTIAL
  }
  await invoice.save()
}

export async function createPayment(clinicId, input) {
  const invoice = await Invoice.findOne({ _id: input.invoiceId, clinicId })
  if (!invoice) {
    throw new ApiError(400, 'Invoice does not belong to this clinic')
  }

  const payment = await Payment.create({
    clinicId,
    invoiceId: input.invoiceId,
    amount: input.amount,
    method: input.method,
    paidOn: input.paidOn,
    notes: input.notes || '',
  })

  await refreshInvoiceStatus(clinicId, input.invoiceId)
  return payment.toSafeObject()
}

export async function listPayments(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.invoiceId) filter.invoiceId = query.invoiceId

  const [items, total] = await Promise.all([
    Payment.find(filter).sort({ paidOn: -1 }).skip(skip).limit(limit),
    Payment.countDocuments(filter),
  ])

  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

export async function getPayment(clinicId, paymentId) {
  const payment = await Payment.findOne({ _id: paymentId, clinicId })
  if (!payment) {
    throw new ApiError(404, 'Payment not found')
  }
  return payment.toSafeObject()
}

export async function deletePayment(clinicId, paymentId) {
  const payment = await Payment.findOne({ _id: paymentId, clinicId })
  if (!payment) {
    throw new ApiError(404, 'Payment not found')
  }
  await payment.deleteOne()
  await refreshInvoiceStatus(clinicId, payment.invoiceId)
  return { id: payment._id.toString(), invoiceId: payment.invoiceId.toString() }
}
