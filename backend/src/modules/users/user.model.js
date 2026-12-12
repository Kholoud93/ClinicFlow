import mongoose from 'mongoose'
import { ACCOUNT_STATUS } from '../../constants/roles.js'

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    // Public address of the profile photo ('' = none); the image itself is a UserPhoto.
    photo: { type: String, default: '' },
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
    // "Log out of all devices": tokens issued up to this time are rejected.
    sessionsRevokedAt: { type: Date, default: null },
    // Two-step verification with an authenticator app. Secrets are encrypted
    // and recovery codes hashed; none of it is ever returned by the API.
    twoFactor: {
      enabled: { type: Boolean, default: false },
      secret: { type: String, default: null, select: false },
      pendingSecret: { type: String, default: null, select: false },
      recoveryCodes: { type: [String], default: [], select: false },
      lastStep: { type: Number, default: -1, select: false },
      enabledAt: { type: Date, default: null },
    },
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
    photo: this.photo || '',
    twoFactorEnabled: Boolean(this.twoFactor?.enabled),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const User = mongoose.model('User', userSchema)
