import mongoose from 'mongoose'
import { PAYMENT_METHODS } from '../../constants/roles.js'

const paymentSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    amount: { type: Number, required: true, min: 0.01 },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    paidOn: { type: String, required: true },
    notes: { type: String, default: '' },
  },
  { timestamps: true },
)

paymentSchema.index({ clinicId: 1, invoiceId: 1, paidOn: -1 })

paymentSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    invoiceId: this.invoiceId.toString(),
    amount: this.amount,
    method: this.method,
    paidOn: this.paidOn,
    notes: this.notes,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Payment = mongoose.model('Payment', paymentSchema)
