import mongoose from 'mongoose'
import { APPOINTMENT_MODE, CURRENCIES, DEPARTMENTS, VISIT_TYPES } from '../../constants/roles.js'

const serviceSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    specialtyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Specialty', required: true },
    department: { type: String, enum: DEPARTMENTS, required: true, index: true },
    name: { type: String, required: true, trim: true },
    durationMinutes: { type: Number, required: true, min: 5 },
    price: { type: Number, required: true, min: 0 },
    // Where the visit happens; an online and an in-clinic session are separate
    // services so each can have its own price and length.
    mode: { type: String, enum: Object.values(APPOINTMENT_MODE), default: APPOINTMENT_MODE.IN_PERSON },
    // A dollar price (e.g. online sessions for patients abroad) is billed and reported apart from pounds.
    currency: { type: String, enum: CURRENCIES, default: 'EGP' },
    // The kind of visit this service usually is ('' = follow-up); a new patient's first visit is 'first' whatever the service.
    visitType: { type: String, enum: ['', ...VISIT_TYPES], default: '' },
    // An operation (surgery or procedure). Contracts cover operations only for the doctors they name.
    surgery: { type: Boolean, default: false },
    // Charged by the pulse (laser and similar): the visit bills the pulses it used
    // at this price, after any pulse package the patient has. 0: a flat-price service.
    pricePerPulse: { type: Number, default: 0, min: 0 },
    // The clinician's share of this service, the same for every clinician (it replaces their own
    // share on it): `percent` of what is left after `deduct` comes off (a fixed amount per session,
    // a percentage of the price, or an amount per pulse). percent null: the clinician's own share.
    doctorShare: {
      percent: { type: Number, default: null, min: 0, max: 100 },
      deduct: { type: Number, default: 0, min: 0 },
      deductType: { type: String, enum: ['fixed', 'percent', 'per-pulse'], default: 'fixed' },
    },
    active: { type: Boolean, default: true },
    // Offered on the clinic's booking site; off: staff still book it from the system.
    onSite: { type: Boolean, default: true },
    // Deleted by the clinic owner while visits still use it: gone from every list
    // and picker, kept only so those visits still show its name.
    deletedAt: { type: Date, default: null },
    // Held while a test (a service of the test kind) is being booked: one booking of it at a time.
    testBookingLockUntil: { type: Date, default: null, select: false },
  },
  { timestamps: true },
)

serviceSchema.index({ clinicId: 1, specialtyId: 1, name: 1 })

serviceSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    specialtyId: this.specialtyId.toString(),
    department: this.department,
    name: this.name,
    durationMinutes: this.durationMinutes,
    price: this.price,
    mode: this.mode || 'in-person',
    currency: this.currency || 'EGP',
    visitType: this.visitType || '',
    surgery: Boolean(this.surgery),
    pricePerPulse: this.pricePerPulse ?? 0,
    doctorShare: {
      percent: this.doctorShare?.percent ?? null,
      deduct: this.doctorShare?.deduct ?? 0,
      deductType: this.doctorShare?.deductType ?? 'fixed',
    },
    active: this.active,
    onSite: this.onSite !== false,
    deleted: Boolean(this.deletedAt),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Service = mongoose.model('Service', serviceSchema)
