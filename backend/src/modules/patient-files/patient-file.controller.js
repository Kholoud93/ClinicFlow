import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import * as files from './patient-file.service.js'

async function context(req) {
  return { clinicId: req.clinicId, user: req.user, scope: await clinicalScope(req) }
}

export async function list(req, res) {
  const data = await files.listFiles(await context(req), req.query.patientId)
  await audit(req, 'file.list', { patientId: req.query.patientId })
  return sendSuccess(res, { message: 'Files', data })
}

export async function add(req, res) {
  const data = await files.addFile(await context(req), req.query, req.get('content-type')?.split(';')[0].trim(), req.body)
  await audit(req, 'file.create', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'File saved', data })
}

export async function content(req, res) {
  const file = await files.fileContent(await context(req), req.params.fileId)
  await audit(req, 'file.view', { entityId: req.params.fileId, patientId: file.patientId })
  res.set({
    'Content-Type': file.contentType,
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    // A PDF is opened by the browser: no scripts, no access to the app.
    'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
  })
  return res.send(file.data)
}

export async function remove(req, res) {
  const data = await files.removeFile(await context(req), req.params.fileId)
  await audit(req, 'file.delete', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'File deleted', data })
}
