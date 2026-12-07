import { APPOINTMENT_STATUS, INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicToday } from '../../utils/clinic-time.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Appointment } from '../appointments/appointment.model.js'
import { contractTermsForVisit } from '../contracts/contract.service.js'
import { PatientPackage } from '../packages/package.model.js'
import { Patient } from '../patients/patient.model.js'
import { Payment } from '../payments/payment.model.js'
import { netPaid, paidBySource, refreshInvoiceStatus } from '../payments/payment.service.js'
import { Service } from '../services/service.model.js'
import { Invoice, contractShareOf, invoiceTotals } from './invoice.model.js'

async function nextInvoiceNumber(clinicId, date) {
  const prefix = `INV-${date.slice(0, 4)}-`
  const last = await Invoice.findOne({ clinicId, number: { $regex: `^${prefix}\\d+$` } })
    .sort({ number: -1 })
    .select('number')
  const next = last ? Number(last.number.slice(prefix.length)) + 1 : 1
  return `${prefix}${String(next).padStart(4, '0')}`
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

export async function createInvoice(clinicId, input) {
  if (input.status === INVOICE_STATUS.VOID) {
    throw new ApiError(400, 'Cancel an invoice from its page instead')
  }
  assertDiscount(input.items, input.discount)
  const patient = await Patient.findOne({ _id: input.patientId, clinicId })
  if (!patient) {
    throw new ApiError(400, 'Patient does not belong to this clinic')
  }
  let terms = {}
  if (input.appointmentId) {
    const appointment = await Appointment.findOne({ _id: input.appointmentId, clinicId })
    if (!appointment || appointment.patientId.toString() !== patient._id.toString()) {
      throw new ApiError(400, 'Appointment does not belong to this patient')
    }
    await assertBillable(clinicId, appointment)
    const subtotal = input.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
    terms = await contractTermsForVisit(clinicId, appointment, subtotal - Math.min(input.discount ?? 0, subtotal))
  }

  const invoice = await insertInvoice(
    clinicId,
    {
      patientId: input.patientId,
      appointmentId: input.appointmentId || null,
      number: input.number,
      dueOn: input.dueOn,
      status: input.status || INVOICE_STATUS.OPEN,
      items: input.items,
      discount: input.discount ?? 0,
      ...terms,
    },
    input.issuedOn,
  )
  return invoice.toSafeObject()
}

/** Bills one session at its service price. */
export async function createInvoiceForAppointment(clinic, appointmentId) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId: clinic._id })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  await assertBillable(clinic._id, appointment)
  const service = await Service.findOne({ _id: appointment.serviceId, clinicId: clinic._id })
  if (!service) {
    throw new ApiError(400, 'The service for this session no longer exists')
  }

  const today = clinicToday(clinic.timezone)
  const terms = await contractTermsForVisit(clinic._id, appointment, service.price)
  const invoice = await insertInvoice(
    clinic._id,
    {
      patientId: appointment.patientId,
      appointmentId: appointment._id,
      dueOn: today,
      status: INVOICE_STATUS.OPEN,
      items: [{ description: `${service.name} · ${appointment.date}`, quantity: 1, unitPrice: service.price }],
      ...terms,
    },
    today,
  )
  return invoice.toSafeObject()
}

/** Completed sessions that are neither invoiced nor covered by a package. */
export async function listUnbilled(clinicId) {
  const completed = await Appointment.find({
    clinicId,
    status: APPOINTMENT_STATUS.COMPLETED,
    patientPackageId: null,
  })
    .sort({ startAt: -1 })
    .limit(500)
  if (completed.length === 0) return []

  const billed = await Invoice.find({
    clinicId,
    appointmentId: { $in: completed.map((item) => item._id) },
    status: { $ne: INVOICE_STATUS.VOID },
  }).select('appointmentId')
  const billedIds = new Set(billed.map((item) => item.appointmentId.toString()))
  const open = completed.filter((item) => !billedIds.has(item._id.toString()))

  const services = await Service.find({ clinicId, _id: { $in: [...new Set(open.map((item) => item.serviceId.toString()))] } })
  const byId = new Map(services.map((item) => [item._id.toString(), item]))
  return open.map((item) => {
    const service = byId.get(item.serviceId.toString())
    return {
      appointmentId: item._id.toString(),
      patientId: item.patientId.toString(),
      doctorId: item.doctorId.toString(),
      serviceId: item.serviceId.toString(),
      serviceName: service?.name ?? '',
      price: service?.price ?? 0,
      date: item.date,
      startTime: item.startTime,
      mode: item.mode,
      payer: item.payer ?? 'cash',
      contractId: item.contractId ? item.contractId.toString() : null,
    }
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

export async function updateInvoice(clinicId, invoiceId, input) {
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
  if (input.status !== undefined) invoice.status = input.status
  if (input.dueOn !== undefined) invoice.dueOn = input.dueOn
  if (input.items !== undefined) invoice.items = input.items
  if (input.discount !== undefined) invoice.discount = input.discount
  if (input.approvalNumber !== undefined && invoice.contractId) invoice.approvalNumber = input.approvalNumber
  assertDiscount(invoice.items, invoice.discount)
  const paid = await netPaid(clinicId, invoice._id)
  if (invoiceTotals(invoice).total < paid - 0.005) {
    throw new ApiError(409, 'The new total is less than what the patient already paid; refund first')
  }
  if (invoice.contractId && (input.items !== undefined || input.discount !== undefined)) {
    // The contract's share follows the new total until the claim is sent.
    if (invoice.claim?.status !== 'pending') {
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
  return (await Invoice.findById(invoice._id)).toSafeObject()
}

/**
 * Cancels an invoice with a reason. It stays on record (numbers are never
 * reused) but no longer counts as owed. Money paid must be refunded first.
 */
export async function voidInvoice(clinicId, invoiceId, reason) {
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
