import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { sendSuccess } from '../../utils/response.js'
import * as platformService from './platform.service.js'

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
  const data = await platformService.createPlatformClinic(req.body)
  return sendSuccess(res, {
    status: 201,
    message: 'Clinic created successfully',
    data,
  })
}

export async function updateClinic(req, res) {
  const data = await platformService.updatePlatformClinic(req.params.clinicId, req.body)
  return sendSuccess(res, { message: 'Clinic updated successfully', data })
}

export async function updateStatus(req, res) {
  const data = await platformService.updatePlatformClinicStatus(req.params.clinicId, req.body.status)
  return sendSuccess(res, { message: 'Clinic status updated', data })
}

export async function removeClinic(req, res) {
  const data = await platformService.deletePlatformClinic(req.params.clinicId)
  return sendSuccess(res, { message: 'Clinic deleted', data })
}
