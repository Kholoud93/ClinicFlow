import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import * as staffService from './staff.service.js'

export async function list(req, res) {
  const data = await staffService.listStaff(req.clinicId, { search: req.query.search })
  return sendSuccess(res, { message: 'Staff retrieved', data })
}

export async function create(req, res) {
  const data = await staffService.createStaff(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Staff member created', data })
}

export async function update(req, res) {
  const data = await staffService.updateStaff(req.clinicId, req.params.membershipId, req.body)
  return sendSuccess(res, { message: 'Staff member updated', data })
}

export async function remove(req, res) {
  const data = await staffService.removeStaff(req.clinicId, req.params.membershipId, req.user._id)
  await audit(req, 'staff.remove', { entityId: data.id })
  return sendSuccess(res, { message: 'Staff member removed', data })
}
