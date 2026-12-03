import { APPOINTMENT_STATUS, INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicToday } from '../../utils/clinic-time.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Patient } from '../patients/patient.model.js'
import { Service } from '../services/service.model.js'
import { PatientPackage } from '../packages/package.model.js'
import { Payment } from '../payments/payment.model.js'
import { Invoice } from './invoice.model.js'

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

export async function createInvoice(clinicId, input) {
  const patient = await Patient.findOne({ _id: input.patientId, clinicId })
  if (!patient) {
    throw new ApiError(400, 'Patient does not belong to this clinic')
  }
  if (input.appointmentId) {
    const appointment = await Appointment.findOne({ _id: input.appointmentId, clinicId })
    if (!appointment || appointment.patientId.toString() !== patient._id.toString()) {
      throw new ApiError(400, 'Appointment does not belong to this patient')
    }
    await assertBillable(clinicId, appointment)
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
  const invoice = await insertInvoice(
    clinic._id,
    {
      patientId: appointment.patientId,
      appointmentId: appointment._id,
      dueOn: today,
      status: INVOICE_STATUS.OPEN,
      items: [{ description: `${service.name} · ${appointment.date}`, quantity: 1, unitPrice: service.price }],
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
  if (input.status !== undefined) invoice.status = input.status
  if (input.dueOn !== undefined) invoice.dueOn = input.dueOn
  if (input.items !== undefined) invoice.items = input.items
  await invoice.save()
  return invoice.toSafeObject()
}

// Only an invoice raised by mistake can go: once money is recorded against it,
// or it belongs to a package, it stays and can be marked void instead.
export async function deleteInvoice(clinicId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, clinicId })
  if (!invoice) {
    throw new ApiError(404, 'Invoice not found')
  }
  if (await Payment.exists({ clinicId, invoiceId })) {
    throw new ApiError(409, 'This invoice has payments. Delete the payments first or void the invoice.')
  }
  if (await PatientPackage.exists({ clinicId, invoiceId })) {
    throw new ApiError(409, 'This invoice belongs to a package enrollment. Void it instead.')
  }
  await invoice.deleteOne()
  return { id: invoice._id.toString(), patientId: invoice.patientId.toString() }
}
