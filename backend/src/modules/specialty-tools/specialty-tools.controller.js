import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import * as tools from './specialty-tools.service.js'
import * as entries from './tool-entries.service.js'
import { CLINIC_ROLE } from '../../constants/roles.js'
import { clinicToday } from '../../utils/clinic-time.js'

async function context(req) {
  return { clinicId: req.clinicId, user: req.user, scope: await clinicalScope(req) }
}

export async function dentalChart(req, res) {
  const data = await tools.dentalChart(await context(req), req.query.patientId)
  await audit(req, 'dental.view', { patientId: req.query.patientId })
  return sendSuccess(res, { message: 'Dental chart', data })
}

export async function setTooth(req, res) {
  const { patientId, tooth } = req.params
  const data = await tools.setTooth(await context(req), patientId, tooth, req.body)
  await audit(req, 'dental.update', { patientId })
  return sendSuccess(res, { message: 'Tooth saved', data })
}

export async function listPhotos(req, res) {
  const data = await tools.listPhotos(await context(req), req.query.patientId)
  await audit(req, 'photo.list', { patientId: req.query.patientId })
  return sendSuccess(res, { message: 'Photos', data })
}

export async function addPhoto(req, res) {
  const data = await tools.addPhoto(await context(req), req.query, req.get('content-type')?.split(';')[0].trim(), req.body)
  await audit(req, 'photo.create', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Photo saved', data })
}

export async function photoImage(req, res) {
  const { contentType, data } = await tools.photoImage(await context(req), req.params.photoId)
  res.set({ 'Content-Type': contentType, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' })
  return res.send(data)
}

export async function removePhoto(req, res) {
  const data = await tools.removePhoto(await context(req), req.params.photoId)
  await audit(req, 'photo.delete', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Photo deleted', data })
}

export async function listGrowth(req, res) {
  const data = await tools.listGrowth(await context(req), req.query.patientId)
  await audit(req, 'growth.list', { patientId: req.query.patientId })
  return sendSuccess(res, { message: 'Growth measurements', data })
}

export async function addGrowth(req, res) {
  const data = await tools.addGrowth(await context(req), req.body)
  await audit(req, 'growth.create', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Measurement saved', data })
}

export async function removeGrowth(req, res) {
  const data = await tools.removeGrowth(await context(req), req.params.entryId)
  await audit(req, 'growth.delete', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Measurement deleted', data })
}

export async function listEntries(req, res) {
  const data = await entries.listEntries(await context(req), req.query.tool, req.query.patientId)
  await audit(req, 'tool.list', { patientId: req.query.patientId })
  return sendSuccess(res, { message: 'Records', data })
}

export async function addEntry(req, res) {
  const data = await entries.addEntry(await context(req), req.body)
  await audit(req, 'tool.create', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Record saved', data })
}

export async function updateEntry(req, res) {
  const data = await entries.updateEntry(await context(req), req.params.entryId, req.body)
  await audit(req, 'tool.update', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Record saved', data })
}

export async function removeEntry(req, res) {
  const data = await entries.removeEntry(await context(req), req.params.entryId)
  await audit(req, 'tool.delete', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Record deleted', data })
}

/** The front desk sees every patient's dates; a clinician only their own patients'. */
export async function due(req, res) {
  const frontDesk = req.membership?.role === CLINIC_ROLE.RECEPTIONIST
  const ctx = { clinicId: req.clinicId, user: req.user, scope: frontDesk ? null : await clinicalScope(req) }
  const data = await entries.dueItems(ctx, req.clinic?.specialtyTools ?? [], clinicToday(req.clinic?.timezone || 'Africa/Cairo'))
  return sendSuccess(res, { message: 'Due this week', data })
}
