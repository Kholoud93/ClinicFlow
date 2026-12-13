import mongoose from 'mongoose'
import { CURRENCIES, INVOICE_STATUS } from '../../constants/roles.js'

const invoiceItemSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
  },
  { _id: false },
)

export const CLAIM_STATUSES = ['pending', 'submitted', 'paid', 'rejected']

// What is asked of the insurer or company for a contract invoice.
const claimSchema = new mongoose.Schema(
  {
    status: { type: String, enum: CLAIM_STATUSES, default: 'pending' },
    submittedOn: { type: String, default: '' },
    settledOn: { type: String, default: '' },
    // A rejected claim moves its amount to the patient; this keeps what was asked.
    rejectedAmount: { type: Number, default: 0 },
    note: { type: String, default: '', trim: true },
  },
  { _id: false },
)

const invoiceSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    // The session this invoice bills, when it was raised for one.
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    number: { type: String, required: true, trim: true },
    issuedOn: { type: String, required: true },
    dueOn: { type: String, required: true },
    status: {
      type: String,
      enum: Object.values(INVOICE_STATUS),
      default: INVOICE_STATUS.OPEN,
    },
    items: { type: [invoiceItemSchema], default: [] },
    // A fixed amount off the items' sum (EGP).
    discount: { type: Number, default: 0, min: 0 },
    // Dollar invoices (sessions priced in USD) are paid and reported apart from pounds.
    currency: { type: String, enum: CURRENCIES, default: 'EGP' },
    // Billed to an insurer or company contract: it pays contractShare and the patient the rest.
    contractId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contract', default: null },
    contractShare: { type: Number, default: 0, min: 0 },
    // The contract's terms when the invoice was raised, so later edits to the contract don't change it.
    coveragePercent: { type: Number, default: 0 },
    coverageCap: { type: Number, default: 0 },
    approvalNumber: { type: String, default: '', trim: true },
    claim: { type: claimSchema, default: null },
    // Invoices are cancelled with a reason rather than deleted once used.
    voidReason: { type: String, default: '', trim: true },
    voidedAt: { type: Date, default: null },
  },
  { timestamps: true },
)

invoiceSchema.index({ clinicId: 1, number: 1 }, { unique: true })
invoiceSchema.index({ clinicId: 1, patientId: 1, issuedOn: -1 })
// The invoices list, newest first.
invoiceSchema.index({ clinicId: 1, issuedOn: -1, number: -1 })
invoiceSchema.index({ clinicId: 1, appointmentId: 1 })
invoiceSchema.index({ clinicId: 1, contractId: 1, issuedOn: -1 }, { partialFilterExpression: { contractId: { $type: 'objectId' } } })

/** The contract's part of a total: its percent, up to its cap per visit (0 = no cap). */
export function contractShareOf(total, percent, cap = 0) {
  const share = (total * percent) / 100
  return Math.round(Math.min(share, cap > 0 ? cap : share) * 100) / 100
}

/** Items' sum, the discount, and what the patient owes after it. */
export function invoiceTotals(invoice) {
  const subtotal = invoice.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const discount = Math.min(invoice.discount ?? 0, subtotal)
  return { subtotal, discount, total: subtotal - discount }
}

invoiceSchema.methods.toSafeObject = function toSafeObject() {
  const { subtotal, discount, total } = invoiceTotals(this)
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    patientId: this.patientId.toString(),
    appointmentId: this.appointmentId ? this.appointmentId.toString() : null,
    currency: this.currency || 'EGP',
    number: this.number,
    issuedOn: this.issuedOn,
    dueOn: this.dueOn,
    status: this.status,
    items: this.items,
    subtotal,
    discount,
    total,
    contractId: this.contractId ? this.contractId.toString() : null,
    contractShare: this.contractShare ?? 0,
    patientShare: Math.round((total - (this.contractShare ?? 0)) * 100) / 100,
    coveragePercent: this.coveragePercent ?? 0,
    coverageCap: this.coverageCap ?? 0,
    approvalNumber: this.approvalNumber ?? '',
    claim: this.contractId && this.claim
      ? { status: this.claim.status, submittedOn: this.claim.submittedOn, settledOn: this.claim.settledOn, rejectedAmount: this.claim.rejectedAmount, note: this.claim.note }
      : null,
    voidReason: this.voidReason,
    voidedAt: this.voidedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Invoice = mongoose.model('Invoice', invoiceSchema)
