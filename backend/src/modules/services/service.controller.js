import { CLINIC_ROLE, DEPARTMENTS } from '../../constants/roles.js'
import { sendSuccess } from '../../utils/response.js'
import { ApiError } from '../../utils/api-error.js'
import { memberPermissions } from '../../middleware/clinic-context.js'
import * as serviceService from './service.service.js'

// The clinicians' share of a service is money: only finance roles read or set it.
function assertCanSetShare(req) {
  if (req.body.doctorShare && !memberPermissions(req).includes('finance.edit')) throw new ApiError(403, 'Insufficient clinic permissions')
}

function withoutShare(req, service) {
  if (memberPermissions(req).includes('finance.view')) return service
  const { doctorShare: _hidden, ...rest } = service
  return rest
}

export async function create(req, res) {
  assertCanSetShare(req)
  const data = await serviceService.createService(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Service created successfully', data: withoutShare(req, data) })
}

export async function list(req, res) {
  const data = await serviceService.listServices(req.clinicId, { department: departmentFilter(req.query.department) })
  return sendSuccess(res, { message: 'Services retrieved', data: data.map((item) => withoutShare(req, item)) })
}

export async function update(req, res) {
  assertCanSetShare(req)
  const data = await serviceService.updateService(req.clinicId, req.params.serviceId, req.body)
  return sendSuccess(res, { message: 'Service updated successfully', data: withoutShare(req, data) })
}

export async function remove(req, res) {
  const data = await serviceService.deleteService(req.clinicId, req.params.serviceId, { force: isOwner(req) })
  return sendSuccess(res, { message: 'Service deleted successfully', data })
}

function departmentFilter(value) {
  return DEPARTMENTS.includes(value) ? value : undefined
}

/** Adds services from another system in one go (a dry run only reports). */
export async function importAll(req, res) {
  const data = await serviceService.importServices(req.clinicId, req.body)
  return sendSuccess(res, { status: req.body.dryRun ? 200 : 201, message: req.body.dryRun ? 'Import checked' : 'Services imported', data })
}

// Only the clinic owner or an admin can delete one that is in use.
function isOwner(req) {
  return [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN].includes(req.membership?.role)
}
