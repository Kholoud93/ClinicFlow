import { CLINIC_ROLE } from '../../constants/roles.js'
import { sendSuccess } from '../../utils/response.js'
import * as doctorService from './doctor.service.js'
import { importDoctors } from './doctor-import.js'

export async function importList(req, res) {
  const dryRun = Boolean(req.body.dryRun)
  const data = await importDoctors(req.clinicId, req.body.rows, { dryRun })
  return sendSuccess(res, { status: dryRun ? 200 : 201, message: dryRun ? 'Import checked' : 'Clinicians imported', data })
}

export async function create(req, res) {
  const data = await doctorService.createDoctor(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Doctor created successfully', data })
}

export async function list(req, res) {
  const result = await doctorService.listDoctors(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Doctors retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await doctorService.getDoctor(req.clinicId, req.params.doctorId)
  return sendSuccess(res, { message: 'Doctor details', data })
}

export async function update(req, res) {
  const data = await doctorService.updateDoctor(req.clinicId, req.params.doctorId, req.body)
  return sendSuccess(res, { message: 'Doctor updated successfully', data })
}

export async function remove(req, res) {
  const force = [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN].includes(req.membership?.role)
  const data = await doctorService.deleteDoctor(req.clinicId, req.params.doctorId, { force })
  return sendSuccess(res, { message: 'Doctor deleted', data })
}

export async function me(req, res) {
  const data = await doctorService.getMyClinicianProfile(req.clinicId, req.user)
  return sendSuccess(res, { message: 'Clinician profile', data })
}
