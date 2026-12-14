import mongoose from 'mongoose'

/**
 * A short test a visitor took on the clinic's site and chose to send with
 * their booking. It is their own answer, kept as it was shown to them.
 */
const screeningSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    test: { type: String, required: true },
    instrument: { type: String, required: true },
    title: { type: String, required: true },
    score: { type: Number, required: true },
    max: { type: Number, required: true },
    band: { type: String, default: '' },
    // 0 nothing notable … 3 strong signs.
    level: { type: Number, min: 0, max: 3, default: 0 },
    // An answer about self-harm above "not at all": the clinician should see it first.
    flagged: { type: Boolean, default: false },
    items: {
      type: [{ question: { type: String, required: true }, answer: { type: String, required: true }, _id: false }],
      default: [],
    },
    takenOn: { type: String, required: true },
  },
  { timestamps: true },
)

screeningSchema.index({ clinicId: 1, patientId: 1, createdAt: -1 })
screeningSchema.index({ clinicId: 1, appointmentId: 1 })

screeningSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    patientId: this.patientId.toString(),
    appointmentId: this.appointmentId ? this.appointmentId.toString() : null,
    test: this.test,
    instrument: this.instrument,
    title: this.title,
    score: this.score,
    max: this.max,
    band: this.band,
    level: this.level,
    flagged: this.flagged,
    items: this.items.map((item) => ({ question: item.question, answer: item.answer })),
    takenOn: this.takenOn,
    createdAt: this.createdAt,
  }
}

export const Screening = mongoose.model('Screening', screeningSchema)
