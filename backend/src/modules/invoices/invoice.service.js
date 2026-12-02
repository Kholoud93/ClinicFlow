import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Patient } from '../patients/patient.model.js'
import { Invoice } from './invoice.model.js'

export async function createInvoice(clinicId, input) {
  const patient = await Patient.findOne({ _id: input.patientId, clinicId })
  if (!patient) {
    throw new ApiError(400, 'Patient does not belong to this clinic')
  }

  const invoice = await Invoice.create({
    clinicId,
    patientId: input.patientId,
    number: input.number,
    issuedOn: input.issuedOn,
    dueOn: input.dueOn,
    status: input.status || 'open',
    items: input.items,
  })
  return invoice.toSafeObject()
}

export async function listInvoices(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.patientId) filter.patientId = query.patientId
  if (query.status) filter.status = query.status

  const [items, total] = await Promise.all([
    Invoice.find(filter).sort({ issuedOn: -1 }).skip(skip).limit(limit),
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
