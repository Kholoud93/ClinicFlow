import { memberPermissions } from '../../middleware/clinic-context.js'
import { sendSuccess } from '../../utils/response.js'
import * as reportService from './report.service.js'

export async function dashboard(req, res) {
  const granted = memberPermissions(req)
  const data = await reportService.dashboard(req.clinic, {
    revenue: granted.includes('finance.view'),
    upcoming: granted.includes('appointments.view'),
  })
  return sendSuccess(res, { message: 'Dashboard', data })
}

export async function summary(req, res) {
  const data = await reportService.summary(req.clinic, req.query.range || '30d')
  return sendSuccess(res, { message: 'Report', data })
}
