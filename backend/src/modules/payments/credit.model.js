import mongoose from 'mongoose'
import { PAYMENT_METHODS } from '../../constants/roles.js'

/**
 * Money a patient leaves with the clinic ahead of time (deposit), or takes back
 * (withdraw). Spending it on an invoice is a Payment with method 'balance'.
 */
const creditEntrySchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    kind: { type: String, enum: ['deposit', 'withdraw'], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    date: { type: String, required: true },
    notes: { type: String, default: '' },
    // A deposit taken when booking this visit.
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
  },
  { timestamps: true },
)

creditEntrySchema.index({ clinicId: 1, patientId: 1, date: -1 })

creditEntrySchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    patientId: this.patientId.toString(),
    kind: this.kind,
    amount: this.amount,
    method: this.method,
    date: this.date,
    notes: this.notes,
    appointmentId: this.appointmentId ? this.appointmentId.toString() : null,
    createdAt: this.createdAt,
  }
}

export const CreditEntry = mongoose.model('CreditEntry', creditEntrySchema)
