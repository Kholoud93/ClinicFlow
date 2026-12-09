import mongoose from 'mongoose'

export const PLATFORM_ACTIONS = [
  'clinic.create',
  'clinic.update',
  'clinic.status',
  'clinic.delete',
  'clinic.renew',
  'clinic.collect',
  'clinic.payment',
  'clinic.logo',
  'clinic.notes',
  'owner.password',
]

/** What the platform team did to clinics: who, when, and to which clinic. */
const platformLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, default: '' },
    action: { type: String, enum: PLATFORM_ACTIONS, required: true },
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', default: null },
    clinicName: { type: String, default: '' },
    detail: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

platformLogSchema.index({ createdAt: -1 })
platformLogSchema.index({ clinicId: 1, createdAt: -1 })

platformLogSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    actorName: this.actorName,
    action: this.action,
    clinicId: this.clinicId ? this.clinicId.toString() : null,
    clinicName: this.clinicName,
    detail: this.detail,
    createdAt: this.createdAt,
  }
}

export const PlatformLog = mongoose.model('PlatformLog', platformLogSchema)
