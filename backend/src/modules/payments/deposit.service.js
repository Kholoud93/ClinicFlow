import { INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Invoice, invoiceTotals } from '../invoices/invoice.model.js'
import { Service } from '../services/service.model.js'
import { assertBalanceCovers, balanceOf } from './credit.service.js'
import { CreditEntry } from './credit.model.js'
import { withPatientLock } from './patient-lock.js'
import { Payment } from './payment.model.js'
import { paidBySource, refreshInvoiceStatus } from './payment.service.js'

const round = (value) => Math.round(value * 100) / 100

/** The visit's invoices that still count (a cancelled one gave its money back). */
async function liveInvoices(clinicId, appointmentId) {
  return Invoice.find({ clinicId, appointmentId, status: { $ne: INVOICE_STATUS.VOID } })
}

/** Whether the deposit is still in a live invoice: paid into it and not all refunded back. */
async function depositUsed(clinicId, appointmentId) {
  const invoices = await liveInvoices(clinicId, appointmentId)
  if (!invoices.length) return false
  const payments = await Payment.find({ clinicId, depositFor: appointmentId, kind: 'payment', invoiceId: { $in: invoices.map((item) => item._id) } }).select('_id amount')
  if (!payments.length) return false
  const refunds = await Payment.find({ clinicId, kind: 'refund', refundOf: { $in: payments.map((item) => item._id) } }).select('amount')
  const net = payments.reduce((sum, item) => sum + item.amount, 0) - refunds.reduce((sum, item) => sum + item.amount, 0)
  return net > 0.005
}

/** Pays the visit's invoice from its booking deposit, once. Call while holding the patient's lock. */
async function applyDepositLocked(clinicId, invoice, appointment, { changed = false } = {}) {
  if (!invoice?.appointmentId || [INVOICE_STATUS.DRAFT, INVOICE_STATUS.VOID].includes(invoice.status)) return
  // The deposit is in pounds; a dollar invoice is paid directly.
  if (invoice.currency === 'USD') return
  if (!(appointment?.deposit?.amount > 0)) return
  // Paid in once is enough: a refund of it later was the desk's choice, not a reason to pay it
  // again. The desk changing the deposit after that refund is the reason: it goes in again.
  if (changed) {
    if (await depositUsed(clinicId, appointment._id)) return
  } else {
    const live = (await liveInvoices(clinicId, appointment._id)).map((item) => item._id)
    if (await Payment.exists({ clinicId, depositFor: appointment._id, kind: 'payment', invoiceId: { $in: live } })) return
  }
  const paid = await paidBySource(clinicId, invoice._id)
  const due = invoiceTotals(invoice).total - (invoice.contractShare ?? 0) - paid.patient
  const amount = round(Math.min(appointment.deposit.amount, due, await balanceOf(clinicId, invoice.patientId)))
  if (amount <= 0) return
  await Payment.create({
    clinicId,
    invoiceId: invoice._id,
    amount,
    method: 'balance',
    paidOn: invoice.issuedOn,
    notes: '',
    depositFor: appointment._id,
  })
  await refreshInvoiceStatus(clinicId, invoice._id)
}

/** Called after an invoice is issued: a visit booked with a deposit starts part paid. */
export async function applyDeposit(clinicId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice?.appointmentId) return
  const appointment = await Appointment.findOne({ _id: invoice.appointmentId, clinicId }).select('deposit')
  if (!(appointment?.deposit?.amount > 0)) return
  await withPatientLock(clinicId, invoice.patientId, async () => {
    // Read again under the lock: the invoice may have been cancelled or repriced meanwhile.
    const current = await Invoice.findOne({ _id: invoiceId, clinicId })
    if (!current || current.status === INVOICE_STATUS.VOID) return
    // The lock held is this patient's: an invoice or visit moved meanwhile is left alone.
    if (String(current.patientId) !== String(invoice.patientId) || String(current.appointmentId) !== String(invoice.appointmentId)) return
    const visit = await Appointment.findOne({ _id: invoice.appointmentId, clinicId }).select('deposit patientId')
    if (!visit || String(visit.patientId) !== String(current.patientId)) return
    await applyDepositLocked(clinicId, current, visit)
  })
}

/**
 * Records, changes or removes (amount 0) the deposit taken for a visit. The money
 * goes into the patient's balance, tagged with the visit, and its invoice uses it.
 */
export async function setAppointmentDeposit(clinicId, appointmentId, input, today) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  const service = await Service.findOne({ _id: appointment.serviceId, clinicId }).select('currency')
  if (input.amount > 0 && service?.currency === 'USD') {
    throw new ApiError(400, 'A deposit is taken in pounds; this session is priced in dollars')
  }
  return withPatientLock(clinicId, appointment.patientId, async () => {
    if (await depositUsed(clinicId, appointment._id)) {
      throw new ApiError(409, 'The deposit is already paid into this visit\'s invoice')
    }
    // What the visit's deposit holds now, by payment method.
    const entries = await CreditEntry.find({ clinicId, appointmentId: appointment._id })
    const held = {}
    for (const item of entries) held[item.method] = round((held[item.method] ?? 0) + (item.kind === 'deposit' ? item.amount : -item.amount))
    const heldTotal = round(Object.values(held).reduce((sum, value) => sum + value, 0))
    const amount = Math.max(0, round(input.amount))
    if (amount < heldTotal) {
      // The money must still be in the balance to take (part of) the deposit off.
      await assertBalanceCovers(clinicId, appointment.patientId, round(heldTotal - amount))
    }
    // A change is recorded as new money in or out today, never by editing or deleting
    // what was taken, so every shift's drawer keeps matching the cash it saw.
    const wanted = amount > 0 ? { [input.method]: amount } : {}
    const moves = []
    for (const method of new Set([...Object.keys(held), ...Object.keys(wanted)])) {
      const change = round((wanted[method] ?? 0) - (held[method] ?? 0))
      if (change !== 0) moves.push({ kind: change > 0 ? 'deposit' : 'withdraw', amount: Math.abs(change), method })
    }
    moves.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'withdraw' ? -1 : 1))
    for (const move of moves) {
      await CreditEntry.create({ clinicId, patientId: appointment.patientId, ...move, date: today, notes: '', appointmentId: appointment._id })
    }
    const first = entries.find((item) => item.kind === 'deposit')
    appointment.deposit = amount > 0 ? { amount, method: input.method, paidOn: first?.date ?? today } : null
    await appointment.save()
    // Already billed: the deposit goes onto the open invoice now.
    const [invoice] = await liveInvoices(clinicId, appointment._id)
    if (invoice) await applyDepositLocked(clinicId, invoice, appointment, { changed: true })
    return appointment.toSafeObject()
  })
}
