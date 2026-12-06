import { sendSuccess } from '../../utils/response.js'
import * as drawerService from './cash-drawer.service.js'

export async function current(req, res) {
  const data = await drawerService.currentShift(req.clinic)
  return sendSuccess(res, { message: 'Open shift', data })
}

export async function close(req, res) {
  const data = await drawerService.closeShift(req.clinic, req.user, req.body)
  return sendSuccess(res, { status: 201, message: 'Shift closed', data })
}

export async function closings(req, res) {
  const data = await drawerService.listClosings(req.clinicId)
  return sendSuccess(res, { message: 'Closed shifts', data })
}
