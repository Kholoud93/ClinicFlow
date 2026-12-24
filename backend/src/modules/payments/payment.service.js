import { APPOINTMENT_STATUS, INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Invoice, invoiceTotals } from '../invoices/invoice.model.js'
import { assertBalanceCovers } from './credit.service.js'
import { withPatientLock } from './patient-lock.js'
import { Payment } from './payment.model.js'

// Money is compared to the piastre, so float sums don't block an exact payment.
const EPSILON = 0.005

/** What the patient has paid on an invoice, after refunds. */
export async function netPaid(clinicId, invoiceId) {
  const rows = await Payment.find({ clinicId, invoiceId })
  return rows.reduce((sum, item) => sum + (item.kind === 'refund' ? -item.amount : item.amount), 0)
}

/** What has been paid on an invoice by the patient and by the contract (insurer or company), after refunds. */
export async function paidBySource(clinicId, invoiceId) {
  const rows = await Payment.find({ clinicId, invoiceId })
  const paid = { patient: 0, contract: 0 }
  for (const item of rows) {
    paid[item.method === 'contract' ? 'contract' : 'patient'] += item.kind === 'refund' ? -item.amount : item.amount
  }
  return paid
}

export async function refreshInvoiceStatus(clinicId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice || invoice.status === INVOICE_STATUS.VOID) {
    return
  }
  const paid = await netPaid(clinicId, invoiceId)
  const { total } = invoiceTotals(invoice)

  // A draft is not issued yet: it stays a draft until someone issues it.
  if (invoice.status === INVOICE_STATUS.DRAFT && paid <= EPSILON) {
    return
  }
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
  const invoice = await Invoice.findOne({ _id: input.invoiceId, clinicId })
  if (!invoice) {
    throw new ApiError(400, 'Invoice does not belong to this clinic')
  }
  if (invoice.status === INVOICE_STATUS.VOID) {
    throw new ApiError(409, 'This invoice is cancelled')
  }
  if (invoice.status === INVOICE_STATUS.DRAFT) {
    throw new ApiError(409, 'Issue this draft invoice before recording a payment')
  }
  // Checking what is left and saving the payment happen under the patient's lock.
  return withPatientLock(clinicId, invoice.patientId, () => savePayment(clinicId, invoice._id, input))
}

async function savePayment(clinicId, invoiceId, input) {
  // Read again under the lock: the invoice may have been cancelled or repriced meanwhile.
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice || invoice.status === INVOICE_STATUS.VOID) {
    throw new ApiError(409, 'This invoice is cancelled')
  }
  // On a contract invoice the patient pays only their share; the rest is claimed from the contract.
  const paid = await paidBySource(clinicId, invoice._id)
  const balance = invoiceTotals(invoice).total - (invoice.contractShare ?? 0) - paid.patient
  if (input.amount > balance + EPSILON) {
    throw new ApiError(409, 'Payment is more than the invoice balance')
  }
  // The balance is kept in pounds, so it can't pay a dollar invoice.
  if (input.method === 'balance' && invoice.currency === 'USD') {
    throw new ApiError(409, 'A dollar invoice can\'t be paid from the balance')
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
    currency: invoice.currency ?? 'EGP',
  })

  await refreshInvoiceStatus(clinicId, input.invoiceId)
  return payment.toSafeObject()
}

/** Gives back all or part of a payment. The refund is dated, so reports count it on that day. */
export async function refundPayment(clinicId, paymentId, input) {
  const payment = await Payment.findOne({ _id: paymentId, clinicId })
  if (!payment) {
    throw new ApiError(404, 'Payment not found')
  }
  if (payment.kind === 'refund') {
    throw new ApiError(409, 'A refund cannot be refunded')
  }
  if (payment.method === 'contract') {
    throw new ApiError(409, 'Reopen the claim instead')
  }
  const invoice = await Invoice.findOne({ _id: payment.invoiceId, clinicId }).select('patientId')
  // A payment left without its invoice has nothing to refund against.
  if (!invoice) throw new ApiError(409, 'This payment\'s invoice no longer exists')
  return withPatientLock(clinicId, invoice.patientId, () => saveRefund(clinicId, paymentId, input))
}

async function saveRefund(clinicId, paymentId, input) {
  // Read again under the lock, which deleting a payment also takes: a payment deleted
  // meanwhile is never refunded.
  const payment = await Payment.findOne({ _id: paymentId, clinicId })
  if (!payment) throw new ApiError(404, 'Payment not found')
  const earlier = await Payment.find({ clinicId, refundOf: payment._id })
  const refundable = payment.amount - earlier.reduce((sum, item) => sum + item.amount, 0)
  if (input.amount > refundable + EPSILON) {
    throw new ApiError(409, 'Refund is more than what is left of this payment')
  }
  if (payment.currency === 'USD' && (input.method || payment.method) === 'balance') {
    throw new ApiError(409, 'A dollar invoice can\'t be paid from the balance')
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
    currency: payment.currency ?? 'EGP',
  })
  await refreshInvoiceStatus(clinicId, payment.invoiceId)
  await voidIfVisitCancelled(clinicId, payment.invoiceId)
  return refund.toSafeObject()
}

/**
 * A cancelled visit's invoice that has given all its money back is closed with it, so it
 * doesn't linger among the bills the patient still owes.
 */
async function voidIfVisitCancelled(clinicId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice?.appointmentId || invoice.status === INVOICE_STATUS.VOID) return
  if ((await netPaid(clinicId, invoiceId)) > EPSILON) return
  if (!(await Appointment.exists({ _id: invoice.appointmentId, clinicId, status: APPOINTMENT_STATUS.CANCELLED }))) return
  invoice.status = INVOICE_STATUS.VOID
  invoice.voidReason = 'الموعد اتلغى واترجعت فلوسه'
  invoice.voidedAt = new Date()
  await invoice.save()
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
  const found = await Payment.findOne({ _id: paymentId, clinicId })
  if (!found) {
    throw new ApiError(404, 'Payment not found')
  }
  const invoiceId = found.invoiceId
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId }).select('patientId')
  if (!invoice) {
    // A payment left without its invoice: nothing else to keep in step.
    if (found.method === 'contract') throw new ApiError(409, 'Reopen the claim instead')
    await found.deleteOne()
    return { id: paymentId }
  }
  // Under the patient's money lock, as saving a payment or a refund is, and read again
  // inside it: a refund can't be saved on a payment between the check and the delete.
  await withPatientLock(clinicId, invoice.patientId, () => deletePaymentLocked(clinicId, paymentId))
  await refreshInvoiceStatus(clinicId, invoiceId)
  return { id: paymentId }
}

async function deletePaymentLocked(clinicId, paymentId) {
  const payment = await Payment.findOne({ _id: paymentId, clinicId })
  if (!payment) {
    throw new ApiError(404, 'Payment not found')
  }
  if (payment.method === 'contract') {
    throw new ApiError(409, 'Reopen the claim instead')
  }
  const invoice = await Invoice.findOne({ _id: payment.invoiceId, clinicId })
  // A cancelled invoice holds nothing: its payments and refunds stay as they were.
  if (invoice?.status === INVOICE_STATUS.VOID) {
    throw new ApiError(409, 'This invoice is cancelled; its payments can no longer be changed')
  }
  if (payment.kind !== 'refund' && (await Payment.exists({ clinicId, refundOf: payment._id }))) {
    throw new ApiError(409, 'Delete the refunds of this payment first')
  }
  if (payment.kind === 'refund' && invoice) {
    // Taking back a refund counts its money as paid again: it must fit in what is left
    // on the invoice and, for a refund to the balance, must not leave the balance negative.
    const paid = await paidBySource(clinicId, invoice._id)
    const patientDue = invoiceTotals(invoice).total - (invoice.contractShare ?? 0)
    if (paid.patient + payment.amount > patientDue + EPSILON) {
      throw new ApiError(409, 'The invoice was paid again after this refund; deleting it would count more than the invoice total')
    }
    if (payment.method === 'balance') {
      await assertBalanceCovers(clinicId, invoice.patientId, payment.amount)
    }
  }
  await payment.deleteOne()
}
