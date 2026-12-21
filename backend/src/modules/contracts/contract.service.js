import { INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Invoice, contractShareOf, invoiceTotals } from '../invoices/invoice.model.js'
import { Patient } from '../patients/patient.model.js'
import { withPatientLock } from '../payments/patient-lock.js'
import { Payment } from '../payments/payment.model.js'
import { paidBySource, refreshInvoiceStatus } from '../payments/payment.service.js'
import { Service } from '../services/service.model.js'
import { Contract } from './contract.model.js'

const EPSILON = 0.005
const round = (value) => Math.round(value * 100) / 100
const has = (list, id) => list.some((item) => item.toString() === String(id))

// Why a visit isn't covered, as a code the screens translate, and a message for the API.
const PROBLEMS = {
  inactive: 'This contract is stopped',
  notStarted: 'This contract has not started yet on the visit date',
  expired: 'This contract has ended before the visit date',
  doctor: 'This doctor does not accept this contract',
  service: 'This contract does not cover this service',
  surgery: 'This contract does not cover operations by this doctor',
}

/** Null when the contract covers this visit, otherwise the reason it doesn't. */
export function coverageProblem(contract, { doctorId, service, date }, { billing = false } = {}) {
  // A visit that took place under a contract can still be billed after the
  // contract is stopped: stopping it only blocks new bookings.
  if (!contract.active && !billing) return 'inactive'
  if (contract.validFrom && date < contract.validFrom) return 'notStarted'
  if (contract.validTo && date > contract.validTo) return 'expired'
  if (contract.doctorIds.length && !has(contract.doctorIds, doctorId)) return 'doctor'
  if (contract.serviceIds.length && !has(contract.serviceIds, service._id)) return 'service'
  if (service.surgery && !has(contract.surgeryDoctorIds, doctorId)) return 'surgery'
  return null
}

function notCovered(problem) {
  return new ApiError(400, PROBLEMS[problem], [{ path: 'contractId', message: problem }])
}

async function findContract(clinicId, contractId) {
  const contract = await Contract.findOne({ _id: contractId, clinicId })
  if (!contract) throw new ApiError(400, 'Contract does not belong to this clinic')
  return contract
}

/**
 * Who pays for a visit. A contract visit uses the contract chosen, or the
 * patient's own, and must be covered for that doctor, service and day.
 */
export async function resolvePayer(clinicId, { patient, doctorId, service, date, payer, contractId, approvalNumber }) {
  if (payer !== 'contract') return { payer: 'cash', contractId: null, approvalNumber: '' }
  const chosen = contractId || patient.contractId
  if (!chosen) throw new ApiError(400, 'Choose the contract this patient comes through', [{ path: 'contractId', message: 'required' }])
  const contract = await findContract(clinicId, chosen)
  const problem = coverageProblem(contract, { doctorId, service, date })
  if (problem) throw notCovered(problem)
  return { payer: 'contract', contractId: contract._id, approvalNumber: approvalNumber ?? '' }
}

/** The contract part of a new invoice for a visit, or nothing when the patient pays. */
export async function contractTermsForVisit(clinicId, appointment, total) {
  if (appointment.payer !== 'contract' || !appointment.contractId) return {}
  const [contract, service] = await Promise.all([
    findContract(clinicId, appointment.contractId),
    Service.findOne({ _id: appointment.serviceId, clinicId }),
  ])
  if (!service) throw new ApiError(400, 'The service for this session no longer exists')
  const problem = coverageProblem(contract, { doctorId: appointment.doctorId, service, date: appointment.date }, { billing: true })
  if (problem) throw notCovered(problem)
  if (contract.requiresApproval && !appointment.approvalNumber) {
    throw new ApiError(409, 'Add the approval number from the insurer before billing this visit', [{ path: 'approvalNumber', message: 'required' }])
  }
  return {
    contractId: contract._id,
    coveragePercent: contract.coveragePercent,
    coverageCap: contract.maxPerVisit,
    contractShare: contractShareOf(total, contract.coveragePercent, contract.maxPerVisit),
    approvalNumber: appointment.approvalNumber,
    claim: { status: 'pending' },
  }
}

async function assertListed(clinicId, model, list, message) {
  if (!list?.length) return
  const found = await model.countDocuments({ clinicId, _id: { $in: list } })
  if (found !== new Set(list).size) throw new ApiError(400, message)
}

async function assertReferences(clinicId, input) {
  await assertListed(clinicId, Doctor, input.doctorIds, 'A doctor does not belong to this clinic')
  await assertListed(clinicId, Doctor, input.surgeryDoctorIds, 'A doctor does not belong to this clinic')
  await assertListed(clinicId, Service, input.serviceIds, 'A service does not belong to this clinic')
}

function assertDates(validFrom, validTo) {
  if (validFrom && validTo && validTo < validFrom) throw new ApiError(400, 'The contract ends before it starts')
}

export async function listContracts(clinicId, { activeOnly = false } = {}) {
  const items = await Contract.find({ clinicId, ...(activeOnly ? { active: true } : {}) }).sort({ name: 1 })
  return items.map((item) => item.toSafeObject())
}

export async function createContract(clinicId, input) {
  await assertReferences(clinicId, input)
  assertDates(input.validFrom, input.validTo)
  try {
    return (await Contract.create({ ...input, clinicId })).toSafeObject()
  } catch (error) {
    if (error?.code === 11000) throw new ApiError(409, 'A contract with this name already exists')
    throw error
  }
}

export async function updateContract(clinicId, contractId, input) {
  const contract = await Contract.findOne({ _id: contractId, clinicId })
  if (!contract) throw new ApiError(404, 'Contract not found')
  await assertReferences(clinicId, input)
  Object.assign(contract, input)
  assertDates(contract.validFrom, contract.validTo)
  try {
    await contract.save()
  } catch (error) {
    if (error?.code === 11000) throw new ApiError(409, 'A contract with this name already exists')
    throw error
  }
  return contract.toSafeObject()
}

export async function deleteContract(clinicId, contractId) {
  const contract = await Contract.findOne({ _id: contractId, clinicId })
  if (!contract) throw new ApiError(404, 'Contract not found')
  const [invoices, visits, patients] = await Promise.all([
    Invoice.countDocuments({ clinicId, contractId }),
    Appointment.countDocuments({ clinicId, contractId }),
    Patient.countDocuments({ clinicId, contractId }),
  ])
  if (invoices + visits + patients > 0) throw new ApiError(409, 'This contract is in use; stop it instead')
  await contract.deleteOne()
  return { id: contractId }
}

/** Whether a contract covers a visit, for the booking form. */
export async function checkCoverage(clinicId, contractId, { doctorId, serviceId, date }) {
  const contract = await Contract.findOne({ _id: contractId, clinicId })
  if (!contract) throw new ApiError(404, 'Contract not found')
  const service = await Service.findOne({ _id: serviceId, clinicId })
  if (!service) throw new ApiError(400, 'Service does not belong to this clinic')
  const problem = coverageProblem(contract, { doctorId, service, date })
  return {
    covered: !problem,
    problem,
    coveragePercent: contract.coveragePercent,
    maxPerVisit: contract.maxPerVisit,
    requiresApproval: contract.requiresApproval,
    contractShare: problem ? 0 : contractShareOf(service.price, contract.coveragePercent, contract.maxPerVisit),
    price: service.price,
  }
}

const fullName = (person) => (person ? `${person.firstName} ${person.lastName}`.trim() : '')

/** Contract invoices for a period: what each one claims and where the claim stands. */
export async function listClaims(clinicId, { contractId, status, from, to }) {
  // A draft isn't issued yet, so it claims nothing until it is.
  const filter = { clinicId, contractId: contractId || { $ne: null }, status: { $nin: [INVOICE_STATUS.VOID, INVOICE_STATUS.DRAFT] } }
  // An invoice saved before claims were tracked has none yet: it is still waiting.
  if (status) filter['claim.status'] = status === 'pending' ? { $in: ['pending', null] } : status
  if (from || to) filter.issuedOn = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) }
  const invoices = await Invoice.find(filter).sort({ issuedOn: -1, number: -1 }).limit(1000)

  const [patients, visits, contracts] = await Promise.all([
    Patient.find({ clinicId, _id: { $in: invoices.map((item) => item.patientId) } }).select('firstName lastName fileNumber insuranceNumber'),
    Appointment.find({ clinicId, _id: { $in: invoices.map((item) => item.appointmentId).filter(Boolean) } })
      .select('doctorId serviceId date')
      .populate('doctorId', 'firstName lastName')
      .populate('serviceId', 'name surgery'),
    Contract.find({ clinicId }).select('name'),
  ])
  const patientById = new Map(patients.map((item) => [item._id.toString(), item]))
  const visitById = new Map(visits.map((item) => [item._id.toString(), item]))
  const contractName = new Map(contracts.map((item) => [item._id.toString(), item.name]))

  const totals = { claimed: 0, pending: 0, submitted: 0, paid: 0, rejected: 0 }
  const items = invoices.map((invoice) => {
    const patient = patientById.get(invoice.patientId.toString())
    const visit = invoice.appointmentId ? visitById.get(invoice.appointmentId.toString()) : null
    const claimStatus = claimStatusOf(invoice)
    const asked = claimStatus === 'rejected' ? invoice.claim.rejectedAmount : invoice.contractShare
    totals.claimed += asked
    totals[claimStatus] += asked
    return {
      invoiceId: invoice._id.toString(),
      number: invoice.number,
      issuedOn: invoice.issuedOn,
      contractId: invoice.contractId.toString(),
      contractName: contractName.get(invoice.contractId.toString()) ?? '',
      patientId: invoice.patientId.toString(),
      patientName: fullName(patient),
      fileNumber: patient?.fileNumber ?? null,
      memberNumber: patient?.insuranceNumber ?? '',
      doctorName: fullName(visit?.doctorId),
      serviceName: visit?.serviceId?.name ?? invoice.items[0]?.description ?? '',
      surgery: Boolean(visit?.serviceId?.surgery),
      visitDate: visit?.date ?? invoice.issuedOn,
      approvalNumber: invoice.approvalNumber ?? '',
      total: invoiceTotals(invoice).total,
      contractShare: invoice.contractShare,
      patientShare: round(invoiceTotals(invoice).total - invoice.contractShare),
      claim: { status: claimStatus, submittedOn: invoice.claim?.submittedOn ?? '', settledOn: invoice.claim?.settledOn ?? '', rejectedAmount: invoice.claim?.rejectedAmount ?? 0, note: invoice.claim?.note ?? '' },
    }
  })
  for (const key of Object.keys(totals)) totals[key] = round(totals[key])
  return { items, totals }
}

/** Where a contract invoice's claim stands; one with no claim yet is still waiting. */
export const claimStatusOf = (invoice) => invoice.claim?.status ?? 'pending'

/** Gives an invoice saved before claims were tracked its waiting claim, so it can be written. */
function ensureClaim(invoice) {
  if (!invoice.claim) invoice.claim = { status: 'pending' }
  return invoice.claim
}

/** Runs each invoice's work on its own; one busy patient never stops the rest of a batch. */
async function eachInvoice(invoices, work) {
  const busy = []
  for (const invoice of invoices) {
    try {
      await work(invoice)
    } catch (error) {
      if (!(error instanceof ApiError) || error.statusCode !== 409) throw error
      busy.push(invoice.number)
    }
  }
  if (busy.length) {
    throw new ApiError(409, `The other claims were saved, but these invoices were busy: ${busy.join(', ')}. Try them again.`)
  }
}

/** An issued invoice, not cancelled: the only kind a claim can be sent or paid on. */
const claimable = (invoice) => Boolean(invoice) && ![INVOICE_STATUS.VOID, INVOICE_STATUS.DRAFT].includes(invoice.status)

async function claimInvoices(clinicId, invoiceIds) {
  const invoices = await Invoice.find({ clinicId, _id: { $in: invoiceIds }, contractId: { $ne: null } })
  if (invoices.length !== new Set(invoiceIds).size) throw new ApiError(404, 'Claim not found')
  for (const invoice of invoices) {
    if (invoice.status === INVOICE_STATUS.VOID) throw new ApiError(409, `Invoice ${invoice.number} is cancelled`)
    // Paying a draft's claim would move it out of draft without issuing it.
    if (invoice.status === INVOICE_STATUS.DRAFT) throw new ApiError(409, `Invoice ${invoice.number} is still a draft; issue it first`)
  }
  return invoices
}

/** Marks claims as sent to the insurer or company. */
export async function submitClaims(clinicId, { invoiceIds, submittedOn }) {
  const invoices = await claimInvoices(clinicId, invoiceIds)
  for (const invoice of invoices) {
    // Already sent or settled in an earlier try of this batch: skipped, so a retry finishes the rest.
    if (claimStatusOf(invoice) === 'rejected') throw new ApiError(409, `The claim for ${invoice.number} was rejected`)
  }
  await eachInvoice(invoices.filter((item) => claimStatusOf(item) === 'pending'), ({ _id, patientId }) =>
    // Under the patient's money lock, which changing the invoice's amount also takes:
    // a claim is never marked sent while its share is being changed.
    withPatientLock(clinicId, patientId, async () => {
      const invoice = await Invoice.findOne({ _id, clinicId })
      // Cancelled (or made a draft) meanwhile: nothing to send.
      if (!claimable(invoice) || claimStatusOf(invoice) !== 'pending') return
      const claim = ensureClaim(invoice)
      claim.status = 'submitted'
      claim.submittedOn = submittedOn
      await invoice.save()
    }))
  return (await Invoice.find({ clinicId, _id: { $in: invoiceIds } })).map((item) => item.toSafeObject())
}

/** The insurer or company paid these claims: their share is recorded as a payment on each invoice. */
export async function payClaims(clinicId, { invoiceIds, paidOn, note }) {
  const invoices = await claimInvoices(clinicId, invoiceIds)
  for (const invoice of invoices) {
    // Paid in an earlier try of this batch: skipped, so a retry finishes the rest.
    if (claimStatusOf(invoice) === 'rejected') throw new ApiError(409, `The claim for ${invoice.number} was rejected`)
  }
  const open = (invoice) => ['pending', 'submitted'].includes(claimStatusOf(invoice))
  await eachInvoice(invoices.filter(open), ({ _id, patientId }) =>
    // Under the patient's lock, and checked again inside it, so two clicks never pay one claim twice.
    withPatientLock(clinicId, patientId, async () => {
      const invoice = await Invoice.findOne({ _id, clinicId })
      // Cancelled meanwhile: the insurer's money never lands on it.
      if (!claimable(invoice) || !open(invoice)) return
      const due = round(invoice.contractShare - (await paidBySource(clinicId, invoice._id)).contract)
      if (due > EPSILON) {
        // In the invoice's currency, as every payment on it is.
        await Payment.create({ clinicId, invoiceId: invoice._id, amount: due, method: 'contract', currency: invoice.currency ?? 'EGP', paidOn, notes: note || '' })
      }
      const claim = ensureClaim(invoice)
      claim.status = 'paid'
      claim.settledOn = paidOn
      if (!claim.submittedOn) claim.submittedOn = paidOn
      if (note) claim.note = note
      await invoice.save()
      await refreshInvoiceStatus(clinicId, invoice._id)
    }))
  return (await Invoice.find({ _id: { $in: invoiceIds } })).map((item) => item.toSafeObject())
}

/** The insurer or company refused: the patient now owes the whole bill. */
export async function rejectClaim(clinicId, invoiceId, { note, rejectedOn }) {
  const [{ patientId }] = await claimInvoices(clinicId, [invoiceId])
  // What the patient owes changes: under their money lock, read again inside it.
  return withPatientLock(clinicId, patientId, async () => {
    const [invoice] = await claimInvoices(clinicId, [invoiceId])
    if (!['pending', 'submitted'].includes(claimStatusOf(invoice))) throw new ApiError(409, 'This claim is already settled')
    const claim = ensureClaim(invoice)
    claim.status = 'rejected'
    claim.rejectedAmount = invoice.contractShare
    claim.settledOn = rejectedOn
    claim.note = note
    invoice.contractShare = 0
    await invoice.save()
    await refreshInvoiceStatus(clinicId, invoice._id)
    return invoice.toSafeObject()
  })
}

/** Undoes a payment or a rejection recorded by mistake; the claim goes back to waiting. */
export async function reopenClaim(clinicId, invoiceId) {
  const [{ patientId }] = await claimInvoices(clinicId, [invoiceId])
  // What the patient owes changes: checked and saved under their money lock, so a payment
  // recorded at the same moment is counted.
  return withPatientLock(clinicId, patientId, () => reopenClaimLocked(clinicId, invoiceId))
}

async function reopenClaimLocked(clinicId, invoiceId) {
  const [invoice] = await claimInvoices(clinicId, [invoiceId])
  const status = claimStatusOf(invoice)
  if (status === 'paid') {
    await Payment.deleteMany({ clinicId, invoiceId: invoice._id, method: 'contract' })
  } else if (status === 'rejected') {
    const share = invoice.claim.rejectedAmount
    const paid = await paidBySource(clinicId, invoice._id)
    if (paid.patient > invoiceTotals(invoice).total - share + EPSILON) {
      throw new ApiError(409, 'The patient already paid part of the contract share; refund them first')
    }
    invoice.contractShare = share
    invoice.claim.rejectedAmount = 0
  } else {
    throw new ApiError(409, 'This claim is still open')
  }
  invoice.claim.status = invoice.claim.submittedOn ? 'submitted' : 'pending'
  invoice.claim.settledOn = ''
  await invoice.save()
  await refreshInvoiceStatus(clinicId, invoice._id)
  return invoice.toSafeObject()
}
