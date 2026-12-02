import mongoose from 'mongoose'

const medicalRecordSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    date: { type: String, required: true },
    reason: { type: String, default: '' },
    diagnosis: { type: String, required: true, trim: true },
    notes: { type: String, default: '' },
    treatment: { type: String, default: '' },
    bloodPressure: { type: String, default: '' },
    heartRate: { type: Number, default: null },
    temperature: { type: Number, default: null },
  },
  { timestamps: true },
)

medicalRecordSchema.index({ clinicId: 1, patientId: 1, date: -1 })

medicalRecordSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    patientId: this.patientId.toString(),
    doctorId: this.doctorId.toString(),
    appointmentId: this.appointmentId ? this.appointmentId.toString() : null,
    date: this.date,
    reason: this.reason,
    diagnosis: this.diagnosis,
    notes: this.notes,
    treatment: this.treatment,
    bloodPressure: this.bloodPressure,
    heartRate: this.heartRate,
    temperature: this.temperature,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const MedicalRecord = mongoose.model('MedicalRecord', medicalRecordSchema)
