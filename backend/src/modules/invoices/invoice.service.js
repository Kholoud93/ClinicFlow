import mongoose from 'mongoose'
import { APPOINTMENT_STATUS, INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicToday } from '../../utils/clinic-time.js'
import { withRecordLock } from '../../utils/record-lock.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Appointment, pulsesFromPackages } from '../appointments/appointment.model.js'
import { contractTermsForVisit } from '../contracts/contract.service.js'
import { PatientPackage } from '../packages/package.model.js'
import { Patient, specialDiscountAmount } from '../patients/patient.model.js'
import { assertBalanceCovers } from '../payments/credit.service.js'
import { applyDeposit } from '../payments/deposit.service.js'
import { withPatientLock } from '../payments/patient-lock.js'
import { Payment } from '../payments/payment.model.js'
import { netPaid, paidBySource, refreshInvoiceStatus } from '../payments/payment.service.js'
import { Service } from '../services/service.model.js'
import { Invoice, contractShareOf, invoiceTotals } from './invoice.model.js'

async function nextInvoiceNumber(clinicId, date) {
  const prefix = `INV-${date.slice(0, 4)}-`
  // Compare the numbers as numbers: as text, INV-2026-9999 sorts after INV-2026-10000.
  const [last] = await Invoice.aggregate([
    { $match: { clinicId: new mongoose.Types.ObjectId(String(clinicId)), number: { $regex: `^${prefix}\\d+$` } } },
    { $project: { sequence: { $toLong: { $substrCP: ['$number', prefix.length, 20] } } } },
    { $sort: { sequence: -1 } },
    { $limit: 1 },
  ])
  const highest = last ? Number(last.sequence) : 0
  // A counter remembers every number handed out, so deleting the newest invoice
  // never gives its (maybe printed) number to the next one. Atomic, so two desks never share one.
  const counter = await mongoose.connection.collection('invoicecounters').findOneAndUpdate(
    { clinicId: new mongoose.Types.ObjectId(String(clinicId)), prefix },
    [{ $set: { seq: { $add: [{ $max: [{ $ifNull: ['$seq', 0] }, highest] }, 1] } } }],
    { upsert: true, returnDocument: 'after' },
  )
  const next = counter?.seq ?? highest + 1
  return `${prefix}${String(next).padStart(4, '0')}`
}

/** Runs `work` while holding the visit's billing lock, so two clicks can't both bill it. */
export function withBillingLock(clinicId, appointmentId, work) {
  return withRecordLock(
    Appointment,
    { _id: appointmentId, clinicId },
    'billingLockUntil',
    { busy: 'This visit is being updated; try again', missing: 'Appointment not found' },
    work,
  )
}

async function activeInvoiceFor(clinicId, appointmentId) {
  return Invoice.findOne({ clinicId, appointmentId, status: { $ne: INVOICE_STATUS.VOID } })
}

/** Throws when a session can't be billed: cancelled, covered by a package, or already invoiced. */
async function assertBillable(clinicId, appointment) {
  if (appointment.status === APPOINTMENT_STATUS.CANCELLED) {
    throw new ApiError(409, 'Cancelled appointments cannot be invoiced')
  }
  if (appointment.patientPackageId) {
    throw new ApiError(409, 'This session is covered by a package')
  }
  const existing = await activeInvoiceFor(clinicId, appointment._id)
  if (existing) {
    throw new ApiError(409, 'This session already has an invoice', [{ path: 'invoiceId', message: existing._id.toString() }])
  }
}

async function insertInvoice(clinicId, payload, issuedOn) {
  // Numbers are generated per clinic and year; retry if two invoices race for one.
  for (let attempt = 0; ; attempt += 1) {
    const number = payload.number || (await nextInvoiceNumber(clinicId, issuedOn))
    try {
      return await Invoice.create({ ...payload, clinicId, number, issuedOn })
    } catch (error) {
      if (error?.code !== 11000 || payload.number || attempt >= 4) {
        if (error?.code === 11000) throw new ApiError(409, 'An invoice with this number already exists')
        throw error
      }
    }
  }
}

function assertDiscount(items, discount = 0) {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  if (discount > subtotal) {
    throw new ApiError(400, 'Discount is more than the invoice total')
  }
}

/**
 * Only the clinic owner or an admin gives discounts. Anyone else gets the patient's
 * standing discount (set by the owner) and nothing more.
 */
function assertOwnDiscount(requested, allowed) {
  if (requested !== undefined && Math.abs(requested - allowed) > 0.005) {
    throw new ApiError(403, 'Only the clinic owner or an admin can give a discount')
  }
}

/** Lowering the line prices is a discount too: refused below `floor` for anyone else. */
function assertNotUnderpriced(items, floor) {
  if (chargeTotal(items) < floor - 0.005) {
    throw new ApiError(403, 'Only the clinic owner or an admin can lower the price')
  }
}

export async function createInvoice(clinicId, input, { canDiscount = true } = {}) {
  if (input.status === INVOICE_STATUS.VOID) {
    throw new ApiError(400, 'Cancel an invoice from its page instead')
  }
  assertDiscount(input.items, input.discount)
  const patient = await Patient.findOne({ _id: input.patientId, clinicId })
  if (!patient) {
    throw new ApiError(400, 'Patient does not belong to this clinic')
  }
  const subtotal = chargeTotal(input.items)
  // What the invoice says, worked out from the visit as read: under the billing lock for a
  // visit, so the contract terms and currency follow the visit as it is when saved.
  const payloadFor = async (appointment) => {
    let currency = input.currency ?? 'EGP'
    if (appointment) {
      const service = await Service.findOne({ _id: appointment.serviceId, clinicId })
      // A visit is billed in its service's currency.
      currency = service?.currency ?? 'EGP'
    }
    // No discount given: the patient's standing discount (VIP, colleague) applies.
    const standing = specialDiscountAmount(patient, subtotal, currency)
    if (!canDiscount) assertOwnDiscount(input.discount, standing)
    const discount = canDiscount ? input.discount ?? standing : standing
    const terms = appointment
      ? await contractTermsForVisit(clinicId, appointment, subtotal - Math.min(discount, subtotal))
      : {}
    return {
      patientId: input.patientId,
      appointmentId: input.appointmentId || null,
      number: input.number,
      dueOn: input.dueOn,
      // Paid or partly paid comes from recorded payments, never from the request.
      status: input.status === INVOICE_STATUS.DRAFT ? INVOICE_STATUS.DRAFT : INVOICE_STATUS.OPEN,
      items: input.items,
      discount,
      currency,
      ...terms,
    }
  }
  const belongs = (appointment) => appointment && appointment.patientId.toString() === patient._id.toString()
  if (input.appointmentId) {
    const appointment = await Appointment.findOne({ _id: input.appointmentId, clinicId })
    if (!belongs(appointment)) {
      throw new ApiError(400, 'Appointment does not belong to this patient')
    }
    await assertBillable(clinicId, appointment)
  }
  const invoice = input.appointmentId
    ? await withBillingLock(clinicId, input.appointmentId, async () => {
      // Checked again under the lock, which recording pulses also takes: another invoice
      // may have been saved meanwhile, and the pulses are read as saved.
      const current = await Appointment.findOne({ _id: input.appointmentId, clinicId })
      if (!belongs(current)) throw new ApiError(400, 'Appointment does not belong to this patient')
      await assertBillable(clinicId, current)
      const service = await Service.findOne({ _id: current.serviceId, clinicId })
      if (service) {
        const charges = chargeableVisit(service, current)
        // Anyone else bills a visit at no less than its price.
        if (!canDiscount) assertNotUnderpriced(input.items, chargeTotal(charges))
      }
      return insertInvoice(clinicId, await payloadFor(current), input.issuedOn)
    })
    : await insertInvoice(clinicId, await payloadFor(null), input.issuedOn)
  return withDeposit(clinicId, invoice)
}

/** A visit booked with a deposit: its new invoice starts paid by that much. */
async function withDeposit(clinicId, invoice) {
  if (!invoice.appointmentId) return invoice.toSafeObject()
  await applyDepositSafely(clinicId, invoice._id)
  return (await Invoice.findById(invoice._id)).toSafeObject()
}

/**
 * The invoice is already saved: a deposit that can't go in now (another payment for the
 * patient being saved, say) is tried once more, then left for the desk, never failing the save.
 */
async function applyDepositSafely(clinicId, invoiceId) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await applyDeposit(clinicId, invoiceId)
      return
    } catch (error) {
      if (attempt === 1) console.error(`[invoice] could not apply the deposit to ${invoiceId}: ${error.message}`)
      else await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
}

/**
 * What a session is billed: its service price, and for a pulse-charged service
 * the pulses its patient's packages didn't cover, at the price per pulse.
 */
export function visitCharges(service, appointment) {
  const label = `${service.name} · ${appointment.date}`
  if (!(service.pricePerPulse > 0)) return [{ description: label, quantity: 1, unitPrice: service.price }]
  const items = service.price > 0 ? [{ description: label, quantity: 1, unitPrice: service.price }] : []
  const extra = Math.max(0, (appointment.pulses ?? 0) - pulsesFromPackages(appointment))
  // The quantity is the pulse count, so the line needs no word in any one language.
  if (extra > 0) items.push({ description: label, quantity: extra, unitPrice: service.pricePerPulse })
  return items
}

const chargeTotal = (items) => items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)

/**
 * What a visit is billed, refusing one that can't be billed yet or at all: a
 * pulse-charged session whose pulses aren't recorded, or one its packages covered.
 */
function chargeableVisit(service, appointment) {
  if (service.pricePerPulse > 0 && appointment.pulses == null) {
    throw new ApiError(409, 'Record the pulses this session used before billing it')
  }
  const items = visitCharges(service, appointment)
  if (items.length === 0) {
    throw new ApiError(409, 'This session is covered by a package')
  }
  return items
}

/** Bills one session at its service price (or by the pulse, see visitCharges). */
export async function createInvoiceForAppointment(clinic, appointmentId) {
  if (!(await Appointment.exists({ _id: appointmentId, clinicId: clinic._id }))) {
    throw new ApiError(404, 'Appointment not found')
  }
  const today = clinicToday(clinic.timezone)
  const invoice = await withBillingLock(clinic._id, appointmentId, async () => {
    // Read under the lock, which recording pulses also takes: the bill always
    // has the pulses as saved, and a double click bills the session only once.
    const appointment = await Appointment.findOne({ _id: appointmentId, clinicId: clinic._id })
    await assertBillable(clinic._id, appointment)
    const service = await Service.findOne({ _id: appointment.serviceId, clinicId: clinic._id })
    if (!service) {
      throw new ApiError(400, 'The service for this session no longer exists')
    }
    const items = chargeableVisit(service, appointment)
    const patient = await Patient.findOne({ _id: appointment.patientId, clinicId: clinic._id })
    const currency = service.currency ?? 'EGP'
    const discount = specialDiscountAmount(patient, chargeTotal(items), currency)
    const terms = await contractTermsForVisit(clinic._id, appointment, chargeTotal(items) - discount)
    return insertInvoice(clinic._id, {
      patientId: appointment.patientId,
      appointmentId: appointment._id,
      dueOn: today,
      status: INVOICE_STATUS.OPEN,
      items,
      discount,
      currency,
      ...terms,
    }, today)
  })
  return withDeposit(clinic._id, invoice)
}

/** Completed sessions that are neither invoiced nor covered by a package. */
export async function listUnbilled(clinicId) {
  // Leave out invoiced sessions in the query itself, so the limit counts only
  // unbilled ones and an old unbilled session is never pushed out by billed ones.
  const open = await Appointment.aggregate([
    { $match: { clinicId: new mongoose.Types.ObjectId(String(clinicId)), status: APPOINTMENT_STATUS.COMPLETED, patientPackageId: null } },
    {
      $lookup: {
        from: Invoice.collection.name,
        let: { appointmentId: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$appointmentId', '$$appointmentId'] }, status: { $ne: INVOICE_STATUS.VOID } } },
          { $limit: 1 },
          { $project: { _id: 1 } },
        ],
        as: 'invoices',
      },
    },
    { $match: { invoices: { $size: 0 } } },
    { $sort: { startAt: -1 } },
    // High enough that no clinic loses an old unbilled session; only the fields the list uses.
    { $limit: 5000 },
    { $project: { patientId: 1, doctorId: 1, serviceId: 1, date: 1, startTime: 1, mode: 1, payer: 1, contractId: 1, pulses: 1, pulseDraws: 1 } },
  ])
  if (open.length === 0) return []

  const services = await Service.find({ clinicId, _id: { $in: [...new Set(open.map((item) => item.serviceId.toString()))] } })
  const byId = new Map(services.map((item) => [item._id.toString(), item]))
  return open.flatMap((item) => {
    const service = byId.get(item.serviceId.toString())
    const byPulse = service?.pricePerPulse > 0
    const price = service ? chargeTotal(visitCharges(service, item)) : 0
    // A pulse session its packages fully covered has nothing to bill.
    if (byPulse && item.pulses != null && price === 0) return []
    return [{
      appointmentId: item._id.toString(),
      patientId: item.patientId.toString(),
      doctorId: item.doctorId.toString(),
      serviceId: item.serviceId.toString(),
      serviceName: service?.name ?? '',
      price,
      currency: service?.currency === 'USD' ? 'USD' : 'EGP',
      // A pulse session needs its pulses recorded before it can be billed.
      needsPulses: byPulse && item.pulses == null,
      date: item.date,
      startTime: item.startTime,
      mode: item.mode,
      payer: item.payer ?? 'cash',
      contractId: item.contractId ? item.contractId.toString() : null,
    }]
  })
}

export async function listInvoices(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.patientId) filter.patientId = query.patientId
  if (query.appointmentId) filter.appointmentId = query.appointmentId
  if (query.status) filter.status = query.status

  const [items, total] = await Promise.all([
    Invoice.find(filter).sort({ issuedOn: -1, number: -1 }).skip(skip).limit(limit),
    Invoice.countDocuments(filter),
  ])

  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

export async function getInvoice(clinicId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice) {
    throw new ApiError(404, 'Invoice not found')
  }
  return invoice.toSafeObject()
}

export async function updateInvoice(clinicId, invoiceId, input, options = {}) {
  const found = await Invoice.findOne({ _id: invoiceId, clinicId }).select('patientId')
  if (!found) {
    throw new ApiError(404, 'Invoice not found')
  }
  // Under the patient's money lock, so a payment saved meanwhile can't slip past the paid check.
  await withPatientLock(clinicId, found.patientId, () => updateInvoiceLocked(clinicId, invoiceId, input, options))
  // Issuing a draft lets the visit's deposit pay into it (it takes the lock itself).
  await applyDepositSafely(clinicId, invoiceId)
  return (await Invoice.findById(invoiceId)).toSafeObject()
}

async function updateInvoiceLocked(clinicId, invoiceId, input, { canDiscount = true } = {}) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice) {
    throw new ApiError(404, 'Invoice not found')
  }
  if (invoice.status === INVOICE_STATUS.VOID) {
    throw new ApiError(409, 'This invoice is cancelled')
  }
  if (input.status === INVOICE_STATUS.VOID) {
    throw new ApiError(400, 'Cancel an invoice with a reason instead')
  }
  // The request can only issue a draft. Open, partly paid and paid follow the payments,
  // and an issued invoice never goes back to being a draft.
  if (input.status === INVOICE_STATUS.DRAFT && invoice.status !== INVOICE_STATUS.DRAFT) {
    throw new ApiError(409, 'An issued invoice cannot go back to draft')
  }
  if (input.status !== undefined && input.status !== INVOICE_STATUS.DRAFT && invoice.status === INVOICE_STATUS.DRAFT) {
    invoice.status = INVOICE_STATUS.OPEN
  }
  if (input.dueOn !== undefined) invoice.dueOn = input.dueOn
  if (canDiscount) {
    if (input.items !== undefined) invoice.items = input.items
    if (input.discount !== undefined) invoice.discount = input.discount
  } else {
    assertOwnDiscount(input.discount, invoice.discount)
    if (input.items !== undefined) {
      // Lines can be added or raised, never brought below what the invoice charged.
      assertNotUnderpriced(input.items, chargeTotal(invoice.items))
      invoice.items = input.items
      // A standing percentage follows the new total; an owner's one-off discount stays as it was.
      const patient = await Patient.findOne({ _id: invoice.patientId, clinicId })
      if (patient?.specialDiscount?.kind) {
        invoice.discount = specialDiscountAmount(patient, chargeTotal(invoice.items), invoice.currency ?? 'EGP')
      }
    }
  }
  if (input.approvalNumber !== undefined && invoice.contractId) invoice.approvalNumber = input.approvalNumber
  assertDiscount(invoice.items, invoice.discount)
  const paid = await netPaid(clinicId, invoice._id)
  if (invoiceTotals(invoice).total < paid - 0.005) {
    throw new ApiError(409, 'The new total is less than what the patient already paid; refund first')
  }
  if (invoice.contractId && (input.items !== undefined || input.discount !== undefined)) {
    // The contract's share follows the new total until the claim is sent.
    // One saved before claims were tracked has none yet: it is still waiting.
    if ((invoice.claim?.status ?? 'pending') !== 'pending') {
      throw new ApiError(409, 'The claim for this invoice was already sent; reopen it before changing the amount')
    }
    invoice.contractShare = contractShareOf(invoiceTotals(invoice).total, invoice.coveragePercent, invoice.coverageCap)
    const byPatient = (await paidBySource(clinicId, invoice._id)).patient
    if (byPatient > invoiceTotals(invoice).total - invoice.contractShare + 0.005) {
      throw new ApiError(409, 'The new total is less than what the patient already paid; refund first')
    }
  }
  await invoice.save()
  // A discount or price change can settle or reopen the invoice.
  await refreshInvoiceStatus(clinicId, invoice._id)
}

/**
 * Cancels an invoice with a reason. It stays on record (numbers are never
 * reused) but no longer counts as owed. Money paid must be refunded first.
 */
export async function voidInvoice(clinicId, invoiceId, reason) {
  const found = await Invoice.findOne({ _id: invoiceId, clinicId }).select('patientId')
  if (!found) {
    throw new ApiError(404, 'Invoice not found')
  }
  // Under the patient's money lock, so a payment saved meanwhile can't land on a cancelled invoice.
  return withPatientLock(clinicId, found.patientId, () => voidInvoiceLocked(clinicId, invoiceId, reason))
}

async function voidInvoiceLocked(clinicId, invoiceId, reason) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice) {
    throw new ApiError(404, 'Invoice not found')
  }
  if (invoice.status === INVOICE_STATUS.VOID) {
    throw new ApiError(409, 'This invoice is already cancelled')
  }
  if ((await netPaid(clinicId, invoice._id)) > 0.005) {
    throw new ApiError(409, 'Refund the payments on this invoice before cancelling it')
  }
  if (await PatientPackage.exists({ clinicId, invoiceId: invoice._id })) {
    throw new ApiError(409, 'This invoice belongs to a package enrollment')
  }
  invoice.status = INVOICE_STATUS.VOID
  invoice.voidReason = reason
  invoice.voidedAt = new Date()
  await invoice.save()
  return invoice.toSafeObject()
}

/**
 * The owner clearing an invoice entered by mistake (or to try the system out): the invoice
 * and every payment and refund on it go. Package sales stay protected.
 */
export async function deleteInvoiceWithPayments(clinicId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice) throw new ApiError(404, 'Invoice not found')
  if (await PatientPackage.exists({ clinicId, invoiceId })) throw new ApiError(409, 'Invoice is in use')
  // Under the patient's lock: refunds to the balance that were already spent can't be taken back.
  return withPatientLock(clinicId, invoice.patientId, () => dropInvoiceAndPayments(clinicId, invoice))
}

/**
 * Deletes an invoice with every payment and refund on it. Run it under the
 * patient's lock: a balance refund the patient already spent can't be taken back.
 */
export async function dropInvoiceAndPayments(clinicId, invoice) {
  const invoiceId = invoice._id
  const fromBalance = await Payment.find({ clinicId, invoiceId, method: 'balance' }).select('kind amount')
  const balanceLoss = fromBalance.reduce((sum, item) => sum + (item.kind === 'refund' ? item.amount : -item.amount), 0)
  if (balanceLoss > 0) await assertBalanceCovers(clinicId, invoice.patientId, balanceLoss)
  const { deletedCount } = await Payment.deleteMany({ clinicId, invoiceId })
  await invoice.deleteOne()
  return { id: invoiceId.toString(), payments: deletedCount }
}

export async function deleteInvoice(clinicId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice) {
    throw new ApiError(404, 'Invoice not found')
  }
  const [payments, enrollments] = await Promise.all([
    Payment.countDocuments({ clinicId, invoiceId }),
    PatientPackage.countDocuments({ clinicId, invoiceId }),
  ])
  if (payments > 0 || enrollments > 0) {
    throw new ApiError(409, 'Invoice is in use')
  }
  await invoice.deleteOne()
  return { id: invoiceId }
}
