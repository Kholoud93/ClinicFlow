import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Patient } from '../patients/patient.model.js'
import { AuditLog } from './audit-log.model.js'

/**
 * Records who touched clinical data. Call it after the action succeeds.
 * `entityId` and `patientId` may be ids, documents or plain objects with `id`.
 * `patientName` is for when the file is gone by then (a deletion); otherwise it is looked up.
 */
export async function audit(req, action, { entityId = null, patientId = null, patientName = '' } = {}) {
  if (!req.clinicId || !req.user) {
    return
  }
  const idOf = (value) => (value && typeof value === 'object' && 'id' in value ? value.id : value) || null
  try {
    const patient = idOf(patientId)
    let name = patientName
    if (patient && !name) {
      const found = await Patient.findOne({ _id: patient, clinicId: req.clinicId }).select('firstName lastName').lean()
      name = found ? `${found.firstName} ${found.lastName}`.trim() : ''
    }
    await AuditLog.create({
      clinicId: req.clinicId,
      userId: req.user._id,
      userName: req.user.fullName,
      role: req.membership?.role || '',
      action,
      entityId: idOf(entityId),
      patientId: patient,
      patientName: name,
      ip: req.ip || '',
    })
  } catch (error) {
    // An audit write must never be lost silently, but it also must not turn a
    // completed action into an error for the user.
    console.error('[audit] failed to write entry', action, error.message)
  }
}

export async function listAuditLogs(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.patientId) filter.patientId = query.patientId
  if (query.userId) filter.userId = query.userId
  if (query.action) filter.action = query.action
  if (query.from || query.to) {
    filter.createdAt = {}
    if (query.from) filter.createdAt.$gte = new Date(`${query.from}T00:00:00.000Z`)
    if (query.to) filter.createdAt.$lte = new Date(`${query.to}T23:59:59.999Z`)
  }

  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ])
  const patientIds = [...new Set(items.map((item) => item.patientId?.toString()).filter(Boolean))]
  const patients = await Patient.find({ _id: { $in: patientIds }, clinicId }).select('firstName lastName')
  const names = new Map(patients.map((patient) => [patient._id.toString(), `${patient.firstName} ${patient.lastName}`]))

  return {
    items: items.map((item) => {
      const entry = item.toSafeObject()
      return { ...entry, patientName: entry.patientId ? names.get(entry.patientId) || entry.patientName || '' : '' }
    }),
    meta: buildMeta({ page, limit, total }),
  }
}
