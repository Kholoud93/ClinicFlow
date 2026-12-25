import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { sendSuccess } from '../../utils/response.js'
import * as platformService from './platform.service.js'
import * as adminService from './platform-admin.service.js'

export async function stats(_req, res) {
  const data = await platformService.platformStats()
  return sendSuccess(res, { message: 'Platform statistics', data })
}

export async function listClinics(req, res) {
  const pagination = parsePagination(req.query)
  const result = await platformService.listPlatformClinics({
    ...pagination,
    search: req.query.search,
    status: req.query.status,
    subscriptionStatus: req.query.subscriptionStatus,
    due: req.query.due,
  })
  return sendSuccess(res, {
    message: 'Clinics retrieved',
    data: result.items,
    meta: buildMeta({ page: result.page, limit: result.limit, total: result.total }),
  })
}

export async function getClinic(req, res) {
  const data = await platformService.getPlatformClinic(req.params.clinicId)
  return sendSuccess(res, { message: 'Clinic details', data })
}

export async function createClinic(req, res) {
  const data = await platformService.createPlatformClinic(req.body, req.user)
  return sendSuccess(res, {
    status: 201,
    message: 'Clinic created successfully',
    data,
  })
}

export async function updateClinic(req, res) {
  const data = await platformService.updatePlatformClinic(req.params.clinicId, req.body, req.user)
  return sendSuccess(res, { message: 'Clinic updated successfully', data })
}

export async function updateStatus(req, res) {
  const data = await platformService.updatePlatformClinicStatus(req.params.clinicId, req.body.status, req.user)
  return sendSuccess(res, { message: 'Clinic status updated', data })
}

export async function removeClinic(req, res) {
  const data = await platformService.deletePlatformClinic(req.params.clinicId, req.user)
  return sendSuccess(res, { message: 'Clinic deleted', data })
}

export async function renew(req, res) {
  const data = await adminService.renewClinic(req.user, req.params.clinicId, req.body)
  return sendSuccess(res, { message: 'Subscription renewed', data })
}

export async function collect(req, res) {
  const data = await adminService.collectPayment(req.user, req.params.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Payment recorded', data })
}

export async function updatePayment(req, res) {
  const data = await adminService.updatePayment(req.user, req.params.clinicId, req.params.paymentId, req.body)
  return sendSuccess(res, { message: 'Payment updated', data })
}

export async function removePayment(req, res) {
  const data = await adminService.removePayment(req.user, req.params.clinicId, req.params.paymentId)
  return sendSuccess(res, { message: 'Payment deleted', data })
}

export async function collections(_req, res) {
  const data = await adminService.collectionsOverview()
  return sendSuccess(res, { message: 'Collections', data })
}

export async function saveNotes(req, res) {
  const data = await adminService.saveAdminNotes(req.user, req.params.clinicId, req.body.notes)
  return sendSuccess(res, { message: 'Notes saved', data })
}

export async function ownerPassword(req, res) {
  const data = await adminService.resetOwnerPassword(req.user, req.params.clinicId, req.body.password)
  return sendSuccess(res, { message: 'Owner password changed', data })
}

export async function ownerEmail(req, res) {
  const data = await adminService.changeOwnerEmail(req.user, req.params.clinicId, req.body.email)
  return sendSuccess(res, { message: 'Owner email changed', data })
}

/** The address the API is reached at, so a saved logo link works from the web app. */
function publicApiBase(req) {
  return `${req.protocol}://${req.get('host')}${req.baseUrl.replace(/\/platform$/, '')}`
}

export async function saveLogo(req, res) {
  const data = await adminService.saveClinicLogo(req.user, req.params.clinicId, req.body.dataUrl, publicApiBase(req))
  return sendSuccess(res, { message: 'Logo saved', data })
}

export async function removeLogo(req, res) {
  const data = await adminService.removeClinicLogo(req.user, req.params.clinicId)
  return sendSuccess(res, { message: 'Logo removed', data })
}

export async function logs(req, res) {
  const pagination = parsePagination(req.query)
  const result = await adminService.listPlatformLogs({ ...pagination, clinicId: req.query.clinicId })
  return sendSuccess(res, {
    message: 'Platform log',
    data: result.items,
    meta: buildMeta({ page: pagination.page, limit: pagination.limit, total: result.total }),
  })
}

export async function publicLogo(req, res) {
  const logo = await adminService.readClinicLogo(req.params.clinicId)
  res.set('Content-Type', logo.contentType)
  res.set('Cache-Control', 'public, max-age=86400')
  // The web app is on another origin; let it show the image.
  res.set('Cross-Origin-Resource-Policy', 'cross-origin')
  res.set('X-Content-Type-Options', 'nosniff')
  res.send(logo.data)
}
