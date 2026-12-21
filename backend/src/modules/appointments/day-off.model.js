import mongoose from 'mongoose'
import { ApiError } from '../../utils/api-error.js'

/**
 * A day a clinician called off. While it stands, nothing can be booked with
 * them that day: not from the site, not by the desk. Taking the day back
 * removes it.
 */
const doctorDayOffSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    date: { type: String, required: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
)

doctorDayOffSchema.index({ clinicId: 1, doctorId: 1, date: 1 }, { unique: true })

export const DoctorDayOff = mongoose.model('DoctorDayOff', doctorDayOffSchema)

export function isDayOff(clinicId, doctorId, date) {
  return DoctorDayOff.exists({ clinicId, doctorId, date })
}

/** Refuses a booking on a day the clinician called off. */
export async function assertNotDayOff(clinicId, doctorId, date) {
  if (await isDayOff(clinicId, doctorId, date)) {
    throw new ApiError(409, 'The clinician has called off this day; choose another day')
  }
}
