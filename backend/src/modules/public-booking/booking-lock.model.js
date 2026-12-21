import mongoose from 'mongoose'
import { ApiError } from '../../utils/api-error.js'
import { phoneDigits } from '../../utils/phone-digits.js'

/**
 * A short hold on one phone number at one clinic while an online booking finds or
 * opens the visitor's file and books on it. Bookings for other numbers don't wait.
 * A hold left behind by a crash simply expires.
 */
const bookingLockSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    phoneDigits: { type: String, required: true },
    until: { type: Date, default: null },
  },
  { versionKey: false },
)

bookingLockSchema.index({ clinicId: 1, phoneDigits: 1 }, { unique: true })

export const BookingLock = mongoose.model('OnlineBookingLock', bookingLockSchema)

const HOLD_MS = 15_000
const WAIT_MS = 100
const TRIES = 50

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function withPhoneLock(clinicId, phone, work) {
  const digits = phoneDigits(phone)
  let taken = null
  for (let attempt = 0; attempt < TRIES && !taken; attempt += 1) {
    const now = new Date()
    try {
      // Takes a free or expired hold, or makes the first one; a hold someone else has
      // makes the insert clash on the unique key.
      taken = await BookingLock.findOneAndUpdate(
        { clinicId, phoneDigits: digits, $or: [{ until: null }, { until: { $lt: now } }] },
        { $set: { until: new Date(now.getTime() + HOLD_MS) } },
        { upsert: true, returnDocument: 'after' },
      )
    } catch (error) {
      if (error?.code !== 11000) throw error
    }
    if (!taken) await sleep(WAIT_MS)
  }
  if (!taken) throw new ApiError(409, 'Another booking with this phone number is being saved; try again')
  try {
    return await work()
  } finally {
    // Release only our own hold.
    await BookingLock.updateOne({ _id: taken._id, until: taken.until }, { $set: { until: null } })
  }
}
