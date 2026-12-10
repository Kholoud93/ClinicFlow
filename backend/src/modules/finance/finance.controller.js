import { sendSuccess } from '../../utils/response.js'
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
