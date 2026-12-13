import mongoose from 'mongoose'
import { CURRENCIES, PAYMENT_SOURCES } from '../../constants/roles.js'

const paymentSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    amount: { type: Number, required: true, min: 0.01 },
    method: { type: String, enum: PAYMENT_SOURCES, required: true },
    paidOn: { type: String, required: true },
    notes: { type: String, default: '' },
    // A refund gives money back from an earlier payment; reports subtract it.
    kind: { type: String, enum: ['payment', 'refund'], default: 'payment' },
    refundOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    // Paid from the deposit taken when this visit was booked.
    depositFor: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    // The invoice's currency, so pounds and dollars are never added together.
    currency: { type: String, enum: CURRENCIES, default: 'EGP' },
  },
  { timestamps: true },
)

paymentSchema.index({ clinicId: 1, invoiceId: 1, paidOn: -1 })
// The payments list, newest first.
paymentSchema.index({ clinicId: 1, paidOn: -1, createdAt: -1 })

paymentSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    invoiceId: this.invoiceId.toString(),
    amount: this.amount,
    method: this.method,
    paidOn: this.paidOn,
    notes: this.notes,
    kind: this.kind ?? 'payment',
    refundOf: this.refundOf ? this.refundOf.toString() : null,
    fromDeposit: Boolean(this.depositFor),
    currency: this.currency || 'EGP',
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Payment = mongoose.model('Payment', paymentSchema)
