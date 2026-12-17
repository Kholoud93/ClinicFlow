import { CLINIC_ROLE, DEPARTMENTS } from '../../constants/roles.js'
import { sendSuccess } from '../../utils/response.js'
import * as serviceService from './service.service.js'

export async function create(req, res) {
  const data = await serviceService.createService(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Service created successfully', data })
}

export async function list(req, res) {
  const data = await serviceService.listServices(req.clinicId, { department: departmentFilter(req.query.department) })
  return sendSuccess(res, { message: 'Services retrieved', data })
}

export async function update(req, res) {
  const data = await serviceService.updateService(req.clinicId, req.params.serviceId, req.body)
  return sendSuccess(res, { message: 'Service updated successfully', data })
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
