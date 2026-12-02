import { DEPARTMENTS } from '../../constants/roles.js'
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
  const data = await serviceService.deleteService(req.clinicId, req.params.serviceId)
  return sendSuccess(res, { message: 'Service deleted successfully', data })
}

function departmentFilter(value) {
  return DEPARTMENTS.includes(value) ? value : undefined
}
