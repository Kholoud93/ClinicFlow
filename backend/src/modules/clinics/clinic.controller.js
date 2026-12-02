import { sendSuccess } from '../../utils/response.js'
import * as clinicService from './clinic.service.js'

export async function create(req, res) {
  const data = await clinicService.createClinic(req.user, req.body)
  return sendSuccess(res, { status: 201, message: 'Clinic created successfully', data })
}

export async function getCurrent(req, res) {
  const clinic = await clinicService.getClinic(req.clinic)
  // The signed-in member's role, so the app can show role-specific pages.
  const data = { ...clinic, myRole: req.membership.role }
  return sendSuccess(res, { message: 'Clinic details', data })
}

export async function updateCurrent(req, res) {
  const data = await clinicService.updateClinic(req.clinic, req.body)
  return sendSuccess(res, { message: 'Clinic updated successfully', data })
}

export async function getSettings(req, res) {
  const data = await clinicService.getClinic(req.clinic)
  return sendSuccess(res, { message: 'Clinic settings', data })
}
