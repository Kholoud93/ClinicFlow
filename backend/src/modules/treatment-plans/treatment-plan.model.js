import mongoose from 'mongoose'

export const PLAN_STATUS = {
  ACTIVE: 'active',
  PAUSED: 'paused',
  COMPLETED: 'completed',
}

const treatmentPlanSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    focus: { type: String, required: true, trim: true },
    goals: {
      type: [String],
      required: true,
      validate: [(goals) => goals.length > 0, 'At least one goal is required'],
    },
    interventions: { type: String, default: '', trim: true },
    frequency: { type: String, required: true, trim: true },
    startDate: { type: String, required: true },
    reviewDate: { type: String, required: true },
    status: { type: String, enum: Object.values(PLAN_STATUS), default: PLAN_STATUS.ACTIVE },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true },
)

treatmentPlanSchema.index({ clinicId: 1, patientId: 1, status: 1 })

treatmentPlanSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    patientId: this.patientId.toString(),
    doctorId: this.doctorId.toString(),
    focus: this.focus,
    goals: [...this.goals],
    interventions: this.interventions,
    frequency: this.frequency,
    startDate: this.startDate,
    reviewDate: this.reviewDate,
    status: this.status,
    notes: this.notes,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const TreatmentPlan = mongoose.model('TreatmentPlan', treatmentPlanSchema)
