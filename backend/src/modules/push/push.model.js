import mongoose from 'mongoose'

/** One device that agreed to receive notices for a member (a phone, a browser). */
const pushSubscriptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    // The app's language on that device, so the notice reads the same as the app.
    language: { type: String, enum: ['ar', 'en'], default: 'ar' },
  },
  { timestamps: true },
)

export const PushSubscription = mongoose.model('PushSubscription', pushSubscriptionSchema)

/**
 * The server's own signing keys for push (VAPID). Made once on first use and kept here,
 * so nothing has to be configured on the host.
 */
const pushKeysSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'vapid' },
    publicKey: { type: String, required: true },
    privateKey: { type: String, required: true, select: false },
  },
  { versionKey: false },
)

export const PushKeys = mongoose.model('PushKeys', pushKeysSchema)
