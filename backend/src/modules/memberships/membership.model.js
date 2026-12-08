import mongoose from 'mongoose'
import { CLINIC_ROLES, MEMBERSHIP_STATUS } from '../../constants/roles.js'

const membershipSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    role: { type: String, enum: CLINIC_ROLES, required: true },
    status: {
      type: String,
      enum: Object.values(MEMBERSHIP_STATUS),
      default: MEMBERSHIP_STATUS.ACTIVE,
    },
    // Set when a clinic adds an account that already existed: only that
    // account's owner, signed in, can accept it (see auth invitations).
    needsAcceptance: { type: Boolean, default: false },
  },
  { timestamps: true },
)

membershipSchema.index({ userId: 1, clinicId: 1 }, { unique: true })
membershipSchema.index({ clinicId: 1, role: 1, status: 1 })

membershipSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    clinicId: this.clinicId.toString(),
    role: this.role,
    status: this.status,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Membership = mongoose.model('Membership', membershipSchema)
