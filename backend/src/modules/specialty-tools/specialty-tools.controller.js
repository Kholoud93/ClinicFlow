import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import * as tools from './specialty-tools.service.js'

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
