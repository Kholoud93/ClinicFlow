import { memberPermissions } from '../../middleware/clinic-context.js'
import { clinicToday } from '../../utils/clinic-time.js'
import { sendSuccess } from '../../utils/response.js'
import mongoose from 'mongoose'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import * as reportService from './report.service.js'

export async function dashboard(req, res) {
  const granted = memberPermissions(req)
  // A clinician's overview counts only their own patients and appointments.
  const scope = await clinicalScope(req)
  const own = scope.ownPatients
    ? { doctorId: scope.doctor?._id ?? new mongoose.Types.ObjectId(), patientIds: [...scope.patientIds].map((id) => new mongoose.Types.ObjectId(id)) }
    : null
  const data = await reportService.dashboard(req.clinic, {
    revenue: granted.includes('finance.view'),
    upcoming: granted.includes('appointments.view'),
    own,
  })
  return sendSuccess(res, { message: 'Dashboard', data })
}

export async function daySummary(req, res) {
  const data = await reportService.daySummary(req.clinic, req.query.date || clinicToday(req.clinic.timezone))
  return sendSuccess(res, { message: 'Day summary', data })
}

export async function summary(req, res) {
  const data = await reportService.summary(req.clinic, req.query.range || '30d')
  return sendSuccess(res, { message: 'Report', data })
}
