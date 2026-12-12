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
    passwordChangedAt: { type: Date, default: null },
    // Every sign-in carries this number; raising it (a password change or
    // "Log out of all devices") ends every sign-in made before.
    sessionVersion: { type: Number, default: 0 },
    // Before sign-ins carried the number, these times ended older sign-ins.
    // Only tokens issued before that are checked against them (they expire within days).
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

/** Ends every sign-in made so far, on every device. Call before saving. */
userSchema.methods.endAllSessions = function endAllSessions() {
  this.sessionVersion = (this.sessionVersion ?? 0) + 1
}

export const User = mongoose.model('User', userSchema)
