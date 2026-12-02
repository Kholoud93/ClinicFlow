import mongoose from 'mongoose'
import { MEASURE_IDS } from './measure-definitions.js'

export const MEASURE_SOURCE = {
  CLINICIAN: 'clinician',
  PATIENT: 'patient',
}

const responseSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    measure: { type: String, enum: MEASURE_IDS, required: true },
    answers: { type: [Number], required: true },
    score: { type: Number, required: true },
    severity: { type: String, required: true },
    // The answer to the self-harm item (PHQ-9 item 9); above 0 needs review.
    safetyAnswer: { type: Number, default: 0 },
    takenOn: { type: String, required: true },
    // Filled in with a clinician, or sent to the patient as a link.
    source: { type: String, enum: Object.values(MEASURE_SOURCE), required: true },
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    recordedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    recordedByName: { type: String, default: '' },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true },
)

responseSchema.index({ clinicId: 1, patientId: 1, measure: 1, takenOn: -1 })

responseSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    patientId: this.patientId.toString(),
    measure: this.measure,
    answers: this.answers,
    score: this.score,
    severity: this.severity,
    safetyAnswer: this.safetyAnswer,
    takenOn: this.takenOn,
    source: this.source,
    appointmentId: this.appointmentId ? this.appointmentId.toString() : null,
    recordedByName: this.recordedByName,
    notes: this.notes,
    createdAt: this.createdAt,
  }
}

export const MeasureResponse = mongoose.model('MeasureResponse', responseSchema)

// A single-use link that lets a patient fill in a questionnaire at home.
const requestSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    measures: { type: [{ type: String, enum: MEASURE_IDS }], required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, default: '' },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true },
)

requestSchema.index({ clinicId: 1, patientId: 1, createdAt: -1 })

requestSchema.methods.state = function state(now = new Date()) {
  if (this.completedAt) return 'completed'
  if (this.cancelledAt) return 'cancelled'
  if (this.expiresAt <= now) return 'expired'
  return 'open'
}

requestSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    patientId: this.patientId.toString(),
    measures: this.measures,
    expiresAt: this.expiresAt,
    createdByName: this.createdByName,
    createdAt: this.createdAt,
    completedAt: this.completedAt,
    status: this.state(),
  }
}

export const MeasureRequest = mongoose.model('MeasureRequest', requestSchema)
