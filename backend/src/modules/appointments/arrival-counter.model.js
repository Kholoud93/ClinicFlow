import mongoose from 'mongoose'

/**
 * The last arrival number given on a clinician's day (arrival order). It only
 * goes up, so a number taken back (an undone arrival, a removed or moved visit)
 * is never given to anyone else.
 */
const arrivalCounterSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    date: { type: String, required: true },
    last: { type: Number, default: 0 },
  },
  { versionKey: false },
)

arrivalCounterSchema.index({ clinicId: 1, doctorId: 1, date: 1 }, { unique: true })

export const ArrivalCounter = mongoose.model('ArrivalCounter', arrivalCounterSchema)
