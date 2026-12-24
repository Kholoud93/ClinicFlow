import { CLINIC_ROLE } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { sendSuccess } from '../../utils/response.js'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import * as financeService from './finance.service.js'

export async function listExpenses(req, res) {
  const data = await financeService.listExpenses(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Expenses retrieved', data })
}

export async function createExpense(req, res) {
  const data = await financeService.createExpense(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Expense recorded', data })
}

export async function updateExpense(req, res) {
  const data = await financeService.updateExpense(req.clinicId, req.params.expenseId, req.body)
  return sendSuccess(res, { message: 'Expense updated', data })
}

export async function deleteExpense(req, res) {
  const data = await financeService.deleteExpense(req.clinicId, req.params.expenseId)
  return sendSuccess(res, { message: 'Expense deleted', data })
}

export async function profit(req, res) {
  const data = await financeService.profit(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Profit and loss', data })
}

export async function earnings(req, res) {
  const data = await financeService.earnings(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Clinician earnings', data })
}

// Each charged session behind the earnings, with what the clinician took from it (the doctor's sheet).
export async function earningSessions(req, res) {
  const data = await financeService.earningSessions(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Clinician sessions', data })
}

export async function setOnlineShare(req, res) {
  const data = await financeService.setOnlineShare(req.clinicId, req.params.doctorId, req.body)
  return sendSuccess(res, { message: 'Online share saved', data })
}

/** A clinician's own sessions and pay for a period, optionally only online sessions. */
export async function mine(req, res) {
  const scope = await clinicalScope(req)
  if (!scope.doctor) throw new ApiError(404, 'No clinician profile is linked to this account')
  const report = await financeService.earnings(req.clinicId, { ...req.query, doctorId: scope.doctor._id })
  const row = report.clinicians.find((item) => item.doctorId === scope.doctor._id.toString())
  // The owner's sessions are the owner's own: what is left after the staff's cuts is their part.
  const owner = Boolean(row?.isOwner) || req.membership?.role === CLINIC_ROLE.OWNER
  const earned = owner ? (row?.earned ?? 0) + (row?.clinicNet ?? 0) : row?.earned ?? 0
  const usdEarned = owner ? (row?.usd.earned ?? 0) + (row?.usd.clinicNet ?? 0) : row?.usd.earned ?? 0
  return sendSuccess(res, {
    message: 'My earnings',
    data: {
      from: report.from,
      to: report.to,
      mode: report.mode,
      sessions: row?.sessions ?? 0,
      unbilledSessions: row?.unbilledSessions ?? 0,
      revenue: row?.revenue ?? 0,
      earned: Math.round(earned * 100) / 100,
      usd: { revenue: row?.usd.revenue ?? 0, earned: Math.round(usdEarned * 100) / 100 },
      owner,
      // No pay set for this clinician yet: their part can't be shown as 0.
      hasShare: owner || (scope.doctor.share?.type ?? 'none') !== 'none' || (scope.doctor.onlineShare?.type ?? 'same') !== 'same',
      staffCuts: row?.staffCuts ?? 0,
      // Paid on collected money: the share once every session is paid, and what sessions paid ahead will pay.
      onCollected: report.onCollected,
      expectedEarned: row?.expectedEarned ?? 0,
      unpaidSessions: row?.unpaidSessions ?? 0,
      dueLater: row?.dueLater ?? 0,
      dueLaterSessions: row?.dueLaterSessions ?? 0,
    },
  })
}

export async function setShare(req, res) {
  const data = await financeService.setShare(req.clinicId, req.params.doctorId, req.body)
  return sendSuccess(res, { message: 'Share saved', data })
}

export async function yearly(req, res) {
  const data = await financeService.yearly(req.clinicId, Number(req.query.year))
  return sendSuccess(res, { message: 'Year summary', data })
}

export async function staffCuts(req, res) {
  const data = await financeService.staffCuts(req.clinicId)
  return sendSuccess(res, { message: 'Staff cuts', data })
}

export async function setStaffCuts(req, res) {
  const data = await financeService.setStaffCuts(req.clinicId, req.body.cuts)
  return sendSuccess(res, { message: 'Staff cuts saved', data })
}

export async function usd(req, res) {
  const data = await financeService.usdLedger(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Dollar accounts', data })
}
