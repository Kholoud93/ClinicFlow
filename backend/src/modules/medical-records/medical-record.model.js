import mongoose from 'mongoose'

export const RECORD_TYPE = {
  PSYCHIATRIC_ASSESSMENT: 'psychiatric-assessment',
  PSYCHIATRIC_FOLLOW_UP: 'psychiatric-follow-up',
  THERAPY_SESSION: 'therapy-session',
  GENERAL: 'general',
}

export const PSYCHIATRIC_RECORD_TYPES = [RECORD_TYPE.PSYCHIATRIC_ASSESSMENT, RECORD_TYPE.PSYCHIATRIC_FOLLOW_UP]

export const RECORD_STATUS = {
  DRAFT: 'draft',
  SIGNED: 'signed',
}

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

/** Physical illnesses asked about in a psychiatric assessment. Each holds free text (e.g. "on treatment since 2019"). */
export const ORGANIC_HISTORY_FIELDS = [
  'hypertension',
  'diabetes',
  'hypothyroidism',
  'hyperthyroidism',
  'liver',
  'kidney',
  'cardiac',
  'epilepsy',
  'headInjury',
  'other',
]

const organicHistorySchema = new mongoose.Schema(
  Object.fromEntries(ORGANIC_HISTORY_FIELDS.map((field) => [field, { type: String, default: '', trim: true }])),
  { _id: false },
)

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

// A correction or later note on a signed record. Signed records are never
// edited, so the original stays exactly as it was signed.
const addendumSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true },
    authorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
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
    // What someone accompanying the patient (family, friend) reports.
    complaintInformant: { type: String, default: '' },
    historyOfPresentIllness: { type: String, default: '' },
    organicHistory: { type: organicHistorySchema, default: () => ({}) },
    differentialDiagnosis: { type: String, default: '' },
    mentalStatus: { type: mentalStatusSchema, default: () => ({}) },
    risk: { type: riskSchema, default: () => ({}) },
    session: { type: sessionSchema, default: () => ({}) },
    patientPackageId: { type: mongoose.Schema.Types.ObjectId, ref: 'PatientPackage', default: null },
    // Required on assessments; follow-ups and sessions carry over the latest one when left empty.
    diagnosis: { type: String, default: '', trim: true },
    diagnosisCode: { type: String, default: '', trim: true },
    notes: { type: String, default: '' },
    // Psychotherapy process notes: only the author can ever read them.
    privateNotes: { type: String, default: '' },
    treatment: { type: String, default: '' },
    authorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: Object.values(RECORD_STATUS), default: RECORD_STATUS.DRAFT },
    signedAt: { type: Date, default: null },
    signedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    addenda: { type: [addendumSchema], default: [] },
    bloodPressure: { type: String, default: '' },
    heartRate: { type: Number, default: null },
    temperature: { type: Number, default: null },
  },
  { timestamps: true },
)

medicalRecordSchema.index({ clinicId: 1, patientId: 1, date: -1 })
// The clinic's notes page, newest first, a page at a time.
medicalRecordSchema.index({ clinicId: 1, date: -1, createdAt: -1 })

// `options.includePrivate` is set only for the record's author and the clinic's owner or admins.
medicalRecordSchema.methods.toSafeObject = function toSafeObject(options = {}) {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    patientId: this.patientId.toString(),
    doctorId: this.doctorId.toString(),
    appointmentId: this.appointmentId ? this.appointmentId.toString() : null,
    type: this.type,
    date: this.date,
    reason: this.reason,
    complaintInformant: this.complaintInformant ?? '',
    historyOfPresentIllness: this.historyOfPresentIllness,
    organicHistory: Object.fromEntries(ORGANIC_HISTORY_FIELDS.map((field) => [field, this.organicHistory?.[field] ?? ''])),
    differentialDiagnosis: this.differentialDiagnosis ?? '',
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
    privateNotes: options.includePrivate ? this.privateNotes : undefined,
    hasPrivateNotes: Boolean(this.privateNotes),
    treatment: this.treatment,
    authorUserId: this.authorUserId ? this.authorUserId.toString() : null,
    status: this.status || RECORD_STATUS.DRAFT,
    signedAt: this.signedAt,
    signedByUserId: this.signedByUserId ? this.signedByUserId.toString() : null,
    addenda: (this.addenda || []).map((item) => ({
      id: item._id.toString(),
      text: item.text,
      authorUserId: item.authorUserId.toString(),
      authorName: item.authorName,
      createdAt: item.createdAt,
    })),
    bloodPressure: this.bloodPressure,
    heartRate: this.heartRate,
    temperature: this.temperature,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const MedicalRecord = mongoose.model('MedicalRecord', medicalRecordSchema)
