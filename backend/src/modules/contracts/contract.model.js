import mongoose from 'mongoose'

export const CONTRACT_KINDS = ['insurance', 'company', 'syndicate', 'other']

/**
 * An agreement with an insurer, a company or a syndicate: patients who come
 * through it pay part of the bill (or nothing) and the clinic claims the rest.
 */
const contractSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    name: { type: String, required: true, trim: true },
    kind: { type: String, enum: CONTRACT_KINDS, default: 'insurance' },
    contactName: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true },
    // What part of each bill the contract pays, and the most it pays for one visit (0 = no cap).
    coveragePercent: { type: Number, required: true, min: 0, max: 100 },
    maxPerVisit: { type: Number, default: 0, min: 0 },
    // Doctors who accept it; none listed means every doctor.
    doctorIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Doctor' }], default: [] },
    // Services it covers; none listed means every service.
    serviceIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Service' }], default: [] },
    // Operations are covered only when done by one of these doctors; none means no operations.
    surgeryDoctorIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Doctor' }], default: [] },
    // The insurer must approve each visit first; its approval number goes on the bill.
    requiresApproval: { type: Boolean, default: false },
    validFrom: { type: String, default: '' },
    validTo: { type: String, default: '' },
    notes: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
)

contractSchema.index({ clinicId: 1, name: 1 }, { unique: true })

const ids = (list) => (list ?? []).map((id) => id.toString())

contractSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    name: this.name,
    kind: this.kind,
    contactName: this.contactName,
    phone: this.phone,
    email: this.email,
    coveragePercent: this.coveragePercent,
    maxPerVisit: this.maxPerVisit,
    doctorIds: ids(this.doctorIds),
    serviceIds: ids(this.serviceIds),
    surgeryDoctorIds: ids(this.surgeryDoctorIds),
    requiresApproval: this.requiresApproval,
    validFrom: this.validFrom,
    validTo: this.validTo,
    notes: this.notes,
    active: this.active,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Contract = mongoose.model('Contract', contractSchema)
