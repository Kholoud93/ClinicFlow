import { CLINIC_ROLE, DEPARTMENTS } from '../../constants/roles.js'
import { sendSuccess } from '../../utils/response.js'
import * as specialtyService from './specialty.service.js'

export async function create(req, res) {
  const data = await specialtyService.createSpecialty(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Specialty created successfully', data })
}

export async function list(req, res) {
  const data = await specialtyService.listSpecialties(req.clinicId, { department: departmentFilter(req.query.department) })
  return sendSuccess(res, { message: 'Specialties retrieved', data })
}

export async function update(req, res) {
  const data = await specialtyService.updateSpecialty(req.clinicId, req.params.specialtyId, req.body)
  return sendSuccess(res, { message: 'Specialty updated successfully', data })
}

export async function remove(req, res) {
  const data = await specialtyService.deleteSpecialty(req.clinicId, req.params.specialtyId, { force: isOwner(req) })
  return sendSuccess(res, { message: 'Specialty deleted successfully', data })
}

function departmentFilter(value) {
  return DEPARTMENTS.includes(value) ? value : undefined
}

// Only the clinic owner or an admin can delete one that is in use.
function isOwner(req) {
  return [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN].includes(req.membership?.role)
}
