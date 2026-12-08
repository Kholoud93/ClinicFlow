import { INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { balanceLock, invoiceLock, withLocks } from '../../utils/lock.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Invoice, invoiceTotals } from '../invoices/invoice.model.js'
import { assertBalanceCovers } from './credit.service.js'
import { Payment } from './payment.model.js'

// Money is compared to the piastre, so float sums don't block an exact payment.
const EPSILON = 0.005

/** What the patient has paid on an invoice, after refunds. */
export async function netPaid(clinicId, invoiceId) {
  const rows = await Payment.find({ clinicId, invoiceId })
  return rows.reduce((sum, item) => sum + (item.kind === 'refund' ? -item.amount : item.amount), 0)
}

export async function refreshInvoiceStatus(clinicId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice || invoice.status === INVOICE_STATUS.VOID) {
    return
  }
  const paid = await netPaid(clinicId, invoiceId)
  const { total } = invoiceTotals(invoice)

  if (paid <= EPSILON) {
    invoice.status = INVOICE_STATUS.OPEN
  } else if (paid >= total - EPSILON) {
    invoice.status = INVOICE_STATUS.PAID
  } else {
    invoice.status = INVOICE_STATUS.PARTIAL
  }
  await invoice.save()
}

export async function createPayment(clinicId, input) {
  const found = await Invoice.findOne({ _id: input.invoiceId, clinicId }).select('patientId')
  if (!found) {
    throw new ApiError(400, 'Invoice does not belong to this clinic')
  }
  // The balance checks and the insert run under one lock per invoice (and per
  // patient balance), so two payments at once can't both pass the same check.
  const keys = [invoiceLock(found._id), input.method === 'balance' ? balanceLock(clinicId, found.patientId) : null]
  return withLocks(keys, () => recordPayment(clinicId, input))
}

async function recordPayment(clinicId, input) {
  const invoice = await Invoice.findOne({ _id: input.invoiceId, clinicId })
  if (!invoice) {
    throw new ApiError(400, 'Invoice does not belong to this clinic')
  }
  if (invoice.status === INVOICE_STATUS.VOID) {
    throw new ApiError(409, 'This invoice is cancelled')
  }
  const balance = invoiceTotals(invoice).total - (await netPaid(clinicId, invoice._id))
  if (input.amount > balance + EPSILON) {
    throw new ApiError(409, 'Payment is more than the invoice balance')
  }
  if (input.method === 'balance') {
    await assertBalanceCovers(clinicId, invoice.patientId, input.amount)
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

/** Gives back all or part of a payment. The refund is dated, so reports count it on that day. */
export async function refundPayment(clinicId, paymentId, input) {
  const found = await Payment.findOne({ _id: paymentId, clinicId }).select('invoiceId')
  if (!found) {
    throw new ApiError(404, 'Payment not found')
  }
  return withLocks([invoiceLock(found.invoiceId)], () => recordRefund(clinicId, paymentId, input))
}

async function recordRefund(clinicId, paymentId, input) {
  const payment = await Payment.findOne({ _id: paymentId, clinicId })
  if (!payment) {
    throw new ApiError(404, 'Payment not found')
  }
  if (payment.kind === 'refund') {
    throw new ApiError(409, 'A refund cannot be refunded')
  }
  const earlier = await Payment.find({ clinicId, refundOf: payment._id })
  const refundable = payment.amount - earlier.reduce((sum, item) => sum + item.amount, 0)
  if (input.amount > refundable + EPSILON) {
    throw new ApiError(409, 'Refund is more than what is left of this payment')
  }

  const refund = await Payment.create({
    clinicId,
    invoiceId: payment.invoiceId,
    amount: input.amount,
    method: input.method || payment.method,
    paidOn: input.paidOn,
    notes: input.reason,
    kind: 'refund',
    refundOf: payment._id,
  })
  await refreshInvoiceStatus(clinicId, payment.invoiceId)
  return refund.toSafeObject()
}

export async function listPayments(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.invoiceId) filter.invoiceId = query.invoiceId

  const [items, total] = await Promise.all([
    Payment.find(filter).sort({ paidOn: -1, createdAt: -1 }).skip(skip).limit(limit),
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
  const found = await Payment.findOne({ _id: paymentId, clinicId }).select('invoiceId')
  if (!found) {
    throw new ApiError(404, 'Payment not found')
  }
  const invoice = await Invoice.findOne({ _id: found.invoiceId, clinicId }).select('patientId')
  const keys = [invoiceLock(found.invoiceId), invoice ? balanceLock(clinicId, invoice.patientId) : null]
  return withLocks(keys, () => removePayment(clinicId, paymentId))
}

async function removePayment(clinicId, paymentId) {
  const payment = await Payment.findOne({ _id: paymentId, clinicId })
  if (!payment) {
    throw new ApiError(404, 'Payment not found')
  }
  if (payment.kind !== 'refund' && (await Payment.exists({ clinicId, refundOf: payment._id }))) {
    throw new ApiError(409, 'Delete the refunds of this payment first')
  }
  if (payment.kind === 'refund' && payment.method === 'balance') {
    // Taking back a refund to the balance must not leave the balance negative.
    const invoice = await Invoice.findOne({ _id: payment.invoiceId, clinicId }).select('patientId')
    if (invoice) await assertBalanceCovers(clinicId, invoice.patientId, payment.amount)
  }
  const invoiceId = payment.invoiceId
  await payment.deleteOne()
  await refreshInvoiceStatus(clinicId, invoiceId)
  return { id: paymentId }
}
