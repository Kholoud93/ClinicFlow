import mongoose from 'mongoose'

export const AUDIT_ACTIONS = [
  'patient.view',
  'patient.create',
  'patient.update',
  'patient.consent',
  'patient.risk-flag',
  'patient.import',
  'patient.export',
  'record.import',
  'appointment.import',
  'appointment.cancel-day',
  'appointment.undo-day-off',
  'record.list',
  'record.list-all',
  'record.view',
  'record.create',
  'record.update',
  'record.sign',
  'record.addendum',
  'plan.list',
  'plan.view',
  'plan.create',
  'plan.update',
  'prescription.list',
  'prescription.view',
  'prescription.create',
  'prescription.cancel',
  'measure.list',
  'measure.view',
  'measure.create',
  'measure.request',
  'patient.delete',
  'patient.archive',
  'record.delete',
  'plan.delete',
  'prescription.delete',
  'permissions.update',
  'clinic.export',
  'dental.view',
  'dental.update',
  'photo.list',
  'photo.create',
  'photo.delete',
  'file.list',
  'file.view',
  'file.create',
  'file.delete',
  'examination.list',
  'examination.create',
  'examination.update',
  'examination.delete',
  'examination.import',
  'screening.list',
  'growth.list',
  'growth.create',
  'growth.delete',
  'tool.list',
  'tool.create',
  'tool.update',
  'tool.delete',
]

const auditLogSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    role: { type: String, default: '' },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', default: null },
    // The patient's name when the entry was written, so it still reads after the file is deleted.
    patientName: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

auditLogSchema.index({ clinicId: 1, createdAt: -1 })
auditLogSchema.index({ clinicId: 1, patientId: 1, createdAt: -1 })
auditLogSchema.index({ clinicId: 1, userId: 1, createdAt: -1 })

auditLogSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    userId: this.userId.toString(),
    userName: this.userName,
    role: this.role,
    action: this.action,
    entityId: this.entityId ? this.entityId.toString() : null,
    patientId: this.patientId ? this.patientId.toString() : null,
    patientName: this.patientName ?? '',
    ip: this.ip,
    createdAt: this.createdAt,
  }
}

// Entries are append-only: nothing in the API updates or deletes them.
export const AuditLog = mongoose.model('AuditLog', auditLogSchema)
