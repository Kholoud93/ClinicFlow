export const auditActions = [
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
  'screening.list',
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
  'growth.list',
  'growth.create',
  'growth.delete',
] as const

export type AuditAction = (typeof auditActions)[number]

export type AuditEntry = {
  id: string
  userId: string
  userName: string
  role: string
  action: AuditAction
  entityId: string | null
  patientId: string | null
  patientName: string
  createdAt: string
}

export type AuditFilters = {
  page: number
  patientId?: string
  action?: AuditAction
  from?: string
  to?: string
}
