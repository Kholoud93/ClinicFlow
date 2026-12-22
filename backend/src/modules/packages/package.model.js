import mongoose from 'mongoose'
import { DEPARTMENTS } from '../../constants/roles.js'

/** What a package holds: a number of sessions, or a number of pulses (laser) used across sessions. */
export const PACKAGE_UNIT = { SESSIONS: 'sessions', PULSES: 'pulses' }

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
    unit: { type: String, enum: Object.values(PACKAGE_UNIT), default: PACKAGE_UNIT.SESSIONS },
    sessionCount: { type: Number, default: 0, min: 0 },
    pulseCount: { type: Number, default: 0, min: 0 },
    price: { type: Number, required: true, min: 0 },
    validityDays: { type: Number, required: true, min: 1 },
    // Set: the package lasts this many calendar months from the purchase (validityDays then ~30 a month).
    validityMonths: { type: Number, default: null, min: 1 },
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
    unit: this.unit ?? PACKAGE_UNIT.SESSIONS,
    sessionCount: this.sessionCount,
    pulseCount: this.pulseCount ?? 0,
    price: this.price,
    validityDays: this.validityDays,
    validityMonths: this.validityMonths ?? null,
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
    unit: { type: String, enum: Object.values(PACKAGE_UNIT), default: PACKAGE_UNIT.SESSIONS },
    sessionsTotal: { type: Number, default: 0, min: 0 },
    sessionsUsed: { type: Number, default: 0, min: 0 },
    pulsesTotal: { type: Number, default: 0, min: 0 },
    pulsesUsed: { type: Number, default: 0, min: 0 },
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
    unit: this.unit ?? PACKAGE_UNIT.SESSIONS,
    sessionsTotal: this.sessionsTotal,
    sessionsUsed: this.sessionsUsed,
    pulsesTotal: this.pulsesTotal ?? 0,
    pulsesUsed: this.pulsesUsed ?? 0,
    status: this.status,
    invoiceId: this.invoiceId ? this.invoiceId.toString() : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const SessionPackage = mongoose.model('SessionPackage', packageSchema)
export const PatientPackage = mongoose.model('PatientPackage', enrollmentSchema)
