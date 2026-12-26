import mongoose from 'mongoose'

export const RISK_FLAG_LEVELS = ['none', 'low', 'moderate', 'high']
export const CONSENT_TYPES = ['treatment', 'privacy', 'telehealth']
export const REFERRAL_SOURCES = ['', 'self', 'family', 'friend', 'physician', 'other-clinic', 'online', 'other']
export const PATIENT_TITLES = ['', 'mr', 'mrs', 'ms', 'dr', 'eng']
export const MARITAL_STATUSES = ['', 'single', 'engaged', 'married', 'divorced', 'widowed']
// Why the owner gives this patient a standing discount ('' = none).
export const SPECIAL_DISCOUNT_KINDS = ['', 'vip', 'colleague', 'other']

const emergencyContactSchema = new mongoose.Schema(
  {
    name: { type: String, default: '', trim: true },
    relationship: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
  },
  { _id: false },
)

// A signed consent form, recorded by staff. Withdrawn consents stay in the
// history with the date they were withdrawn.
const consentSchema = new mongoose.Schema({
  type: { type: String, enum: CONSENT_TYPES, required: true },
  givenOn: { type: String, required: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recordedByName: { type: String, default: '' },
  recordedAt: { type: Date, default: Date.now },
  withdrawnAt: { type: Date, default: null },
  withdrawnByName: { type: String, default: '' },
})

// The patient's current safety level. It follows the most recent risk
// assessment in a clinical note, and clinicians can also set it by hand.
const riskFlagSchema = new mongoose.Schema(
  {
    level: { type: String, enum: RISK_FLAG_LEVELS, default: 'none' },
    note: { type: String, default: '', trim: true },
    source: { type: String, enum: ['', 'note', 'manual', 'measure'], default: '' },
    sourceRecordId: { type: mongoose.Schema.Types.ObjectId, ref: 'MedicalRecord', default: null },
    sourceDate: { type: String, default: '' },
    updatedAt: { type: Date, default: null },
    updatedByName: { type: String, default: '' },
  },
  { _id: false },
)

// A standing discount the owner gives a patient (a VIP, a colleague). Reception
// sees it on the file every visit, and new invoices start with it applied.
const specialDiscountSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: SPECIAL_DISCOUNT_KINDS, default: '' },
    type: { type: String, enum: ['percent', 'fixed'], default: 'percent' },
    value: { type: Number, default: 0, min: 0 },
    note: { type: String, default: '', trim: true },
    updatedAt: { type: Date, default: null },
    updatedByName: { type: String, default: '' },
  },
  { _id: false },
)

const patientSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    // The clinic's own file number (1, 2, 3, ...), given when the patient is added.
    fileNumber: { type: Number, default: null },
    title: { type: String, enum: PATIENT_TITLES, default: '' },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    phoneDigits: { type: String, required: true, index: true },
    // The staff member who added the patient, so a clinician sees patients they added.
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    secondPhone: { type: String, default: '', trim: true },
    // Required when staff add a patient; may be empty on imported patients
    // until someone completes the file.
    dateOfBirth: { type: String, default: '' },
    gender: { type: String, enum: ['', 'female', 'male'], default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    // Taken off the clinic's lists by an owner or admin; kept only so old visits
    // and invoices still show who they were for.
    deletedAt: { type: Date, default: null },
    notes: { type: String, default: '' },
    address: { type: String, default: '', trim: true },
    nationalId: { type: String, default: '', trim: true },
    nationality: { type: String, default: '', trim: true },
    maritalStatus: { type: String, enum: MARITAL_STATUSES, default: '' },
    occupation: { type: String, default: '', trim: true },
    // Drugs (or drug groups) the patient is allergic to, as the clinic wrote them; shown on prescriptions.
    allergies: { type: String, default: '', trim: true },
    // The clinician who usually follows this patient.
    primaryDoctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', default: null },
    // The specialist (therapist) following the case alongside the doctor, so each sees the other.
    primaryTherapistId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', default: null },
    tags: { type: [String], default: [] },
    insuranceCompany: { type: String, default: '', trim: true },
    insuranceNumber: { type: String, default: '', trim: true },
    // The clinic's contract this patient usually comes through (insurer, company or syndicate); none = pays cash.
    contractId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contract', default: null },
    // Held briefly while a payment for this patient is checked and saved (see patient-lock.js).
    moneyLockUntil: { type: Date, default: null, select: false },
    // Held while a visit takes pulses from this patient's pulse packages (see withPulseLock).
    pulseLockUntil: { type: Date, default: null, select: false },
    referralDetails: { type: String, default: '', trim: true },
    referredByPatientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', default: null },
    emergencyContact: { type: emergencyContactSchema, default: () => ({}) },
    referralSource: { type: String, enum: REFERRAL_SOURCES, default: '' },
    consents: { type: [consentSchema], default: [] },
    riskFlag: { type: riskFlagSchema, default: () => ({}) },
    specialDiscount: { type: specialDiscountSchema, default: () => ({}) },
  },
  { timestamps: true },
)

patientSchema.index({ clinicId: 1, phoneDigits: 1 })
// The patient list, newest first.
patientSchema.index({ clinicId: 1, createdAt: -1 })
patientSchema.index({ clinicId: 1, lastName: 1, firstName: 1 })
patientSchema.index({ clinicId: 1, 'riskFlag.level': 1 })
patientSchema.index({ clinicId: 1, fileNumber: 1 })

// `options.clinical` adds the clinical reason behind the risk flag; other
// staff (reception) only see the level so they know to alert a clinician.
patientSchema.methods.toSafeObject = function toSafeObject(options = {}) {
  const flag = this.riskFlag || {}
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    fileNumber: this.fileNumber ?? null,
    title: this.title || '',
    firstName: this.firstName,
    lastName: this.lastName,
    email: this.email,
    phone: this.phone,
    secondPhone: this.secondPhone || '',
    dateOfBirth: this.dateOfBirth,
    gender: this.gender,
    status: this.status,
    deleted: Boolean(this.deletedAt),
    // In a mental-health clinic the file notes are clinical: reception doesn't get them.
    notes: options.hideNotes ? '' : this.notes,
    address: this.address || '',
    nationalId: this.nationalId || '',
    nationality: this.nationality || '',
    maritalStatus: this.maritalStatus || '',
    occupation: this.occupation || '',
    allergies: this.allergies || '',
    primaryDoctorId: this.primaryDoctorId ? this.primaryDoctorId.toString() : null,
    primaryTherapistId: this.primaryTherapistId ? this.primaryTherapistId.toString() : null,
    tags: this.tags || [],
    insuranceCompany: this.insuranceCompany || '',
    insuranceNumber: this.insuranceNumber || '',
    contractId: this.contractId ? this.contractId.toString() : null,
    referralDetails: this.referralDetails || '',
    referredByPatientId: this.referredByPatientId ? this.referredByPatientId.toString() : null,
    emergencyContact: {
      name: this.emergencyContact?.name || '',
      relationship: this.emergencyContact?.relationship || '',
      phone: this.emergencyContact?.phone || '',
    },
    referralSource: this.referralSource || '',
    specialDiscount: {
      kind: this.specialDiscount?.kind || '',
      type: this.specialDiscount?.type || 'percent',
      value: this.specialDiscount?.value ?? 0,
      note: this.specialDiscount?.note || '',
      updatedAt: this.specialDiscount?.updatedAt || null,
      updatedByName: this.specialDiscount?.updatedByName || '',
    },
    consents: (this.consents || []).map((consent) => ({
      id: consent._id.toString(),
      type: consent.type,
      givenOn: consent.givenOn,
      recordedByName: consent.recordedByName,
      recordedAt: consent.recordedAt,
      withdrawnAt: consent.withdrawnAt,
      withdrawnByName: consent.withdrawnByName,
    })),
    riskFlag: {
      level: flag.level || 'none',
      source: flag.source || '',
      sourceDate: flag.sourceDate || '',
      updatedAt: flag.updatedAt || null,
      ...(options.clinical
        ? {
            note: flag.note || '',
            updatedByName: flag.updatedByName || '',
            sourceRecordId: flag.sourceRecordId ? flag.sourceRecordId.toString() : null,
          }
        : {}),
    },
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Patient = mongoose.model('Patient', patientSchema)

/**
 * What the patient's standing discount takes off a bill of `subtotal`. A fixed
 * amount is in pounds, so it is not taken off a dollar bill; a percentage is.
 */
export function specialDiscountAmount(patient, subtotal, currency = 'EGP') {
  const discount = patient?.specialDiscount
  if (!discount?.kind || !(discount.value > 0) || !(subtotal > 0)) return 0
  if (discount.type === 'percent') {
    return Math.round(subtotal * Math.min(discount.value, 100)) / 100
  }
  return currency === 'EGP' ? Math.min(discount.value, subtotal) : 0
}
