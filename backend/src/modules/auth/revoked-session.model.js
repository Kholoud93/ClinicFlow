import mongoose from 'mongoose'

/**
 * A sign-in ended with "Log out": its token is refused from then on. Only a
 * SHA-256 hash of the token is kept, and only until the token would have expired.
 */
const revokedSessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
})

revokedSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const RevokedSession = mongoose.model('RevokedSession', revokedSessionSchema)
