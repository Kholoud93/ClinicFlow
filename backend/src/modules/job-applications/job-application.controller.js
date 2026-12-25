import { sendSuccess } from '../../utils/response.js'
import * as applications from './job-application.service.js'

export async function apply(req, res) {
  const data = await applications.applyFromSite(req.params.slug, req.query, req.get('content-type')?.split(';')[0].trim(), req.body)
  return sendSuccess(res, { status: 201, message: 'Application received', data })
}

export async function list(req, res) {
  const data = await applications.listApplications(req.clinicId)
  return sendSuccess(res, { message: 'Applications', data })
}

export async function cv(req, res) {
  const file = await applications.applicationCv(req.clinicId, req.params.applicationId)
  res.set({
    'Content-Type': file.contentType,
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox; default-src 'none'",
  })
  return res.send(file.data)
}

export async function status(req, res) {
  const data = await applications.setApplicationStatus(req.clinicId, req.params.applicationId, req.body.status)
  return sendSuccess(res, { message: 'Application updated', data })
}

export async function remove(req, res) {
  const data = await applications.removeApplication(req.clinicId, req.params.applicationId)
  return sendSuccess(res, { message: 'Application deleted', data })
}
