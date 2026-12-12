import mongoose from 'mongoose'

export const PRESCRIPTION_STATUS = {
  ACTIVE: 'active',
  CANCELLED: 'cancelled',
}

const itemSchema = new mongoose.Schema(
  {
    drugName: { type: String, required: true, trim: true },
    strength: { type: String, default: '', trim: true },
    form: { type: String, default: '', trim: true },
    dose: { type: String, required: true, trim: true },
    frequency: { type: String, required: true, trim: true },
    duration: { type: String, required: true, trim: true },
    instructions: { type: String, default: '', trim: true },
  },
  { _id: false },
)

// A prescription is never edited after it is issued. To change it, the
// psychiatrist cancels it and issues a new one, so the history stays intact.
const prescriptionSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    recordId: { type: mongoose.Schema.Types.ObjectId, ref: 'MedicalRecord', default: null },
    reference: { type: String, required: true, unique: true },
    date: { type: String, required: true },
    items: {
      type: [itemSchema],
      validate: [(items) => items.length > 0, 'At least one medication is required'],
    },
    diagnosis: { type: String, default: '', trim: true },
    notes: { type: String, default: '', trim: true },
    status: { type: String, enum: Object.values(PRESCRIPTION_STATUS), default: PRESCRIPTION_STATUS.ACTIVE },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
)

prescriptionSchema.index({ clinicId: 1, patientId: 1, date: -1 })

prescriptionSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    patientId: this.patientId.toString(),
    doctorId: this.doctorId.toString(),
    recordId: this.recordId ? this.recordId.toString() : null,
    reference: this.reference,
    date: this.date,
    items: this.items.map((item) => ({
      drugName: item.drugName,
      strength: item.strength,
      form: item.form,
      dose: item.dose,
      frequency: item.frequency,
      duration: item.duration,
      instructions: item.instructions,
    })),
    diagnosis: this.diagnosis,
    notes: this.notes,
    status: this.status,
    cancelledAt: this.cancelledAt,
    cancelReason: this.cancelReason,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Prescription = mongoose.model('Prescription', prescriptionSchema)
