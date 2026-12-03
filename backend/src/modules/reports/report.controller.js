import { CLINICAL_ROLES, FINANCE_REPORT_ROLES } from '../../constants/roles.js'
import { sendSuccess } from '../../utils/response.js'
import * as reportService from './report.service.js'

export async function dashboard(req, res) {
  const role = req.membership.role
  const data = await reportService.dashboard(req.clinic, {
    revenue: FINANCE_REPORT_ROLES.includes(role),
    upcoming: CLINICAL_ROLES.includes(role),
  })
  return sendSuccess(res, { message: 'Dashboard', data })
}

export async function summary(req, res) {
  const data = await reportService.summary(req.clinic, req.query.range || '30d')
  return sendSuccess(res, { message: 'Report', data })
}
