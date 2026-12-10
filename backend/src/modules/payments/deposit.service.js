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

async function depositUsed(clinicId, appointmentId) {
  const invoices = await liveInvoices(clinicId, appointmentId)
  if (!invoices.length) return false
  return Boolean(await Payment.exists({ clinicId, depositFor: appointmentId, kind: 'payment', invoiceId: { $in: invoices.map((item) => item._id) } }))
}

/** Pays the visit's invoice from its booking deposit, once. Call while holding the patient's lock. */
async function applyDepositLocked(clinicId, invoice, appointment) {
  if (!invoice?.appointmentId || [INVOICE_STATUS.DRAFT, INVOICE_STATUS.VOID].includes(invoice.status)) return
  // The deposit is in pounds; a dollar invoice is paid directly.
  if (invoice.currency === 'USD') return
  if (!(appointment?.deposit?.amount > 0)) return
  if (await depositUsed(clinicId, appointment._id)) return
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
  await withPatientLock(clinicId, invoice.patientId, () => applyDepositLocked(clinicId, invoice, appointment))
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
    const entry = await CreditEntry.findOne({ clinicId, appointmentId: appointment._id, kind: 'deposit' })
    const amount = round(input.amount)
    if (amount <= 0) {
      if (entry) {
        // The money must still be in the balance to take the deposit off.
        await assertBalanceCovers(clinicId, appointment.patientId, entry.amount)
        await entry.deleteOne()
      }
      appointment.deposit = null
    } else if (entry) {
      if (amount < entry.amount) {
        await assertBalanceCovers(clinicId, appointment.patientId, entry.amount - amount)
      }
      entry.amount = amount
      entry.method = input.method
      await entry.save()
      appointment.deposit = { amount, method: input.method, paidOn: entry.date }
    } else {
      await CreditEntry.create({ clinicId, patientId: appointment.patientId, kind: 'deposit', amount, method: input.method, date: today, notes: '', appointmentId: appointment._id })
      appointment.deposit = { amount, method: input.method, paidOn: today }
    }
    await appointment.save()
    // Already billed: the deposit goes onto the open invoice now.
    const [invoice] = await liveInvoices(clinicId, appointment._id)
    if (invoice) await applyDepositLocked(clinicId, invoice, appointment)
    return appointment.toSafeObject()
  })
}
