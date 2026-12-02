import mongoose from 'mongoose'

export const RECORD_TYPE = {
  PSYCHIATRIC_ASSESSMENT: 'psychiatric-assessment',
  PSYCHIATRIC_FOLLOW_UP: 'psychiatric-follow-up',
  THERAPY_SESSION: 'therapy-session',
  GENERAL: 'general',
}

export const PSYCHIATRIC_RECORD_TYPES = [RECORD_TYPE.PSYCHIATRIC_ASSESSMENT, RECORD_TYPE.PSYCHIATRIC_FOLLOW_UP]

export const RISK_LEVELS = ['none', 'low', 'moderate', 'high']

export const MENTAL_STATUS_FIELDS = [
  'appearance',
  'behavior',
  'speech',
  'mood',
  'affect',
  'thoughtProcess',
  'thoughtContent',
  'perception',
  'cognition',
  'insight',
  'judgment',
]

const mentalStatusSchema = new mongoose.Schema(
  Object.fromEntries(MENTAL_STATUS_FIELDS.map((field) => [field, { type: String, default: '', trim: true }])),
  { _id: false },
)

const sessionSchema = new mongoose.Schema(
  {
    modality: { type: String, default: '', trim: true },
    interventions: { type: String, default: '', trim: true },
    response: { type: String, default: '', trim: true },
    homework: { type: String, default: '', trim: true },
  },
  { _id: false },
)

const riskSchema = new mongoose.Schema(
  {
    suicide: { type: String, enum: RISK_LEVELS, default: 'none' },
    selfHarm: { type: String, enum: RISK_LEVELS, default: 'none' },
    harmToOthers: { type: String, enum: RISK_LEVELS, default: 'none' },
    notes: { type: String, default: '', trim: true },
  },
  { _id: false },
)

const medicalRecordSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    type: { type: String, enum: Object.values(RECORD_TYPE), default: RECORD_TYPE.GENERAL },
    date: { type: String, required: true },
    reason: { type: String, default: '' },
    historyOfPresentIllness: { type: String, default: '' },
    mentalStatus: { type: mentalStatusSchema, default: () => ({}) },
    risk: { type: riskSchema, default: () => ({}) },
    session: { type: sessionSchema, default: () => ({}) },
    patientPackageId: { type: mongoose.Schema.Types.ObjectId, ref: 'PatientPackage', default: null },
    diagnosis: { type: String, required: true, trim: true },
    diagnosisCode: { type: String, default: '', trim: true },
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
    type: this.type,
    date: this.date,
    reason: this.reason,
    historyOfPresentIllness: this.historyOfPresentIllness,
    mentalStatus: Object.fromEntries(MENTAL_STATUS_FIELDS.map((field) => [field, this.mentalStatus?.[field] ?? ''])),
    session: {
      modality: this.session?.modality ?? '',
      interventions: this.session?.interventions ?? '',
      response: this.session?.response ?? '',
      homework: this.session?.homework ?? '',
    },
    patientPackageId: this.patientPackageId ? this.patientPackageId.toString() : null,
    risk: {
      suicide: this.risk?.suicide ?? 'none',
      selfHarm: this.risk?.selfHarm ?? 'none',
      harmToOthers: this.risk?.harmToOthers ?? 'none',
      notes: this.risk?.notes ?? '',
    },
    diagnosis: this.diagnosis,
    diagnosisCode: this.diagnosisCode,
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
