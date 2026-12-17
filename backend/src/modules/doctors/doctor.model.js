import mongoose from 'mongoose'
import { DEPARTMENTS } from '../../constants/roles.js'
import { defaultWorkingHours } from '../../utils/hours.js'

const workingHourSchema = new mongoose.Schema(
  {
    day: { type: Number, min: 0, max: 6, required: true },
    enabled: { type: Boolean, default: true },
    start: { type: String, required: true },
    end: { type: String, required: true },
  },
  { _id: false },
)

const doctorSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // The linked account's profile photo, copied here when the member changes it.
    photo: { type: String, default: '' },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    // The name in Arabic, for messages to patients; empty: the name as it is.
    nameAr: { type: String, default: '', trim: true },
    // The first specialty; kept for filters and older records.
    specialtyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Specialty', required: true },
    // Every specialty the clinician practises, all in one department.
    specialtyIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Specialty' }],
    // Copied from the specialty so clinicians can be filtered by department.
    department: { type: String, enum: DEPARTMENTS, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    status: { type: String, enum: ['active', 'on-leave'], default: 'active' },
    // Removed by the owner or an admin while their visits remain: hidden, history kept.
    deletedAt: { type: Date, default: null },
    // Seen by arrival order: visits are booked for a day, not an hour.
    byArrival: { type: Boolean, default: false },
    yearsExperience: { type: Number, default: 0, min: 0 },
    bio: { type: String, default: '' },
    serviceIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Service' }],
    workingHours: {
      type: [workingHourSchema],
      default: () => defaultWorkingHours(),
    },
    // The clinician's pay per completed session. Kept out of toSafeObject:
    // only finance roles read it, through /finance/earnings.
    // 'clinic-fixed': the clinic keeps `value` from each session and the clinician
    // takes what is left after the staff's cuts.
    share: {
      type: { type: String, enum: ['none', 'percent', 'fixed', 'clinic-fixed'], default: 'none' },
      value: { type: Number, default: 0, min: 0 },
    },
    // Its own pay for online sessions (none: as in the clinic). valueUsd is the
    // fixed amount on sessions priced in dollars.
    onlineShare: {
      type: { type: String, enum: ['same', 'percent', 'fixed', 'clinic-fixed'], default: 'same' },
      value: { type: Number, default: 0, min: 0 },
      valueUsd: { type: Number, default: 0, min: 0 },
    },
    // Held for a moment while a booking checks and takes a slot (see doctor-lock.js).
    bookingLockUntil: { type: Date, default: null, select: false },
  },
  { timestamps: true },
)

doctorSchema.index({ clinicId: 1, specialtyId: 1, status: 1 })
doctorSchema.index({ clinicId: 1, specialtyIds: 1, status: 1 })
doctorSchema.index({ clinicId: 1, department: 1, status: 1 })
doctorSchema.index({ clinicId: 1, email: 1 }, { unique: true })

doctorSchema.methods.allSpecialtyIds = function allSpecialtyIds() {
  const ids = (this.specialtyIds || []).map((id) => id.toString())
  return ids.length ? ids : [this.specialtyId.toString()]
}

doctorSchema.methods.hasSpecialty = function hasSpecialty(specialtyId) {
  return this.allSpecialtyIds().includes(specialtyId.toString())
}

doctorSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    userId: this.userId ? this.userId.toString() : null,
    photo: this.photo || '',
    firstName: this.firstName,
    lastName: this.lastName,
    nameAr: this.nameAr ?? '',
    specialtyId: this.specialtyId.toString(),
    specialtyIds: this.allSpecialtyIds(),
    department: this.department,
    email: this.email,
    phone: this.phone,
    status: this.status,
    deleted: Boolean(this.deletedAt),
    yearsExperience: this.yearsExperience,
    bio: this.bio,
    serviceIds: this.serviceIds.map((id) => id.toString()),
    workingHours: this.workingHours,
    byArrival: Boolean(this.byArrival),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

doctorSchema.methods.toPublicObject = function toPublicObject() {
  return {
    id: this._id.toString(),
    photo: this.photo || '',
    firstName: this.firstName,
    lastName: this.lastName,
    nameAr: this.nameAr ?? '',
    specialtyId: this.specialtyId.toString(),
    specialtyIds: this.allSpecialtyIds(),
    department: this.department,
    status: this.status,
    yearsExperience: this.yearsExperience,
    bio: this.bio,
    serviceIds: this.serviceIds.map((id) => id.toString()),
    workingHours: this.workingHours,
    byArrival: Boolean(this.byArrival),
  }
}

// Matches clinicians who practise a specialty, including older records that
// only have specialtyId.
export function doctorSpecialtyFilter(specialtyId) {
  return { $or: [{ specialtyId }, { specialtyIds: specialtyId }] }
}

export const Doctor = mongoose.model('Doctor', doctorSchema)
