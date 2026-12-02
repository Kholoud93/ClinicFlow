import mongoose from 'mongoose'
import { ACCOUNT_STATUS } from '../../constants/roles.js'

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    accountStatus: {
      type: String,
      enum: Object.values(ACCOUNT_STATUS),
      default: ACCOUNT_STATUS.ACTIVE,
    },
    isPlatformAdmin: { type: Boolean, default: false },
    // Only a SHA-256 hash of the emailed reset token is stored.
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpiresAt: { type: Date, default: null, select: false },
    // Tokens issued before this time are rejected (sign out everywhere).
    passwordChangedAt: { type: Date, default: null },
  },
  { timestamps: true },
)

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    fullName: this.fullName,
    email: this.email,
    phone: this.phone,
    accountStatus: this.accountStatus,
    isPlatformAdmin: this.isPlatformAdmin,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const User = mongoose.model('User', userSchema)
