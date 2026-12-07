import mongoose from 'mongoose'
import { DEPARTMENTS } from '../../constants/roles.js'

export const ENROLLMENT_STATUS = {
  ACTIVE: 'active',
  COMPLETED: 'completed',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
}

const packageSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    department: { type: String, enum: DEPARTMENTS, required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    sessionCount: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    validityDays: { type: Number, required: true, min: 1 },
    // Visits of these services draw a session when they finish. Empty: therapy sessions (mental health) only.
    serviceIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Service' }],
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
)

packageSchema.index({ clinicId: 1, name: 1 })

packageSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    department: this.department,
    name: this.name,
    description: this.description,
    sessionCount: this.sessionCount,
    price: this.price,
    validityDays: this.validityDays,
    serviceIds: (this.serviceIds ?? []).map((id) => id.toString()),
    active: this.active,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

const enrollmentSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    packageId: { type: mongoose.Schema.Types.ObjectId, ref: 'SessionPackage', required: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    purchasedOn: { type: String, required: true },
    expiresOn: { type: String, required: true },
    sessionsTotal: { type: Number, required: true, min: 1 },
    sessionsUsed: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: Object.values(ENROLLMENT_STATUS), default: ENROLLMENT_STATUS.ACTIVE },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
  },
  { timestamps: true },
)

enrollmentSchema.index({ clinicId: 1, patientId: 1, status: 1 })

enrollmentSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    packageId: this.packageId.toString(),
    patientId: this.patientId.toString(),
    purchasedOn: this.purchasedOn,
    expiresOn: this.expiresOn,
    sessionsTotal: this.sessionsTotal,
    sessionsUsed: this.sessionsUsed,
    status: this.status,
    invoiceId: this.invoiceId ? this.invoiceId.toString() : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const SessionPackage = mongoose.model('SessionPackage', packageSchema)
export const PatientPackage = mongoose.model('PatientPackage', enrollmentSchema)
