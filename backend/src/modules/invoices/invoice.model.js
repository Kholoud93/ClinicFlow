import mongoose from 'mongoose'
import { INVOICE_STATUS } from '../../constants/roles.js'

const invoiceItemSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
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
    // Invoices are cancelled with a reason rather than deleted once used.
    voidReason: { type: String, default: '', trim: true },
    voidedAt: { type: Date, default: null },
  },
  { timestamps: true },
)

invoiceSchema.index({ clinicId: 1, number: 1 }, { unique: true })
invoiceSchema.index({ clinicId: 1, patientId: 1, issuedOn: -1 })
invoiceSchema.index({ clinicId: 1, appointmentId: 1 })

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
    number: this.number,
    issuedOn: this.issuedOn,
    dueOn: this.dueOn,
    status: this.status,
    items: this.items,
    subtotal,
    discount,
    total,
    voidReason: this.voidReason,
    voidedAt: this.voidedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Invoice = mongoose.model('Invoice', invoiceSchema)
