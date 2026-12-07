import { sendSuccess } from '../../utils/response.js'
import * as contractService from './contract.service.js'

export async function list(req, res) {
  const data = await contractService.listContracts(req.clinicId)
  return sendSuccess(res, { message: 'Contracts retrieved', data })
}

export async function create(req, res) {
  const data = await contractService.createContract(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Contract created', data })
}

export async function update(req, res) {
  const data = await contractService.updateContract(req.clinicId, req.params.contractId, req.body)
  return sendSuccess(res, { message: 'Contract updated', data })
}

export async function remove(req, res) {
  const data = await contractService.deleteContract(req.clinicId, req.params.contractId)
  return sendSuccess(res, { message: 'Contract deleted', data })
}

export async function coverage(req, res) {
  const data = await contractService.checkCoverage(req.clinicId, req.params.contractId, req.query)
  return sendSuccess(res, { message: 'Coverage checked', data })
}

export async function claims(req, res) {
  const data = await contractService.listClaims(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Claims retrieved', data })
}

export async function submitClaims(req, res) {
  const data = await contractService.submitClaims(req.clinicId, req.body)
  return sendSuccess(res, { message: 'Claims sent', data })
}

export async function payClaims(req, res) {
  const data = await contractService.payClaims(req.clinicId, req.body)
  return sendSuccess(res, { message: 'Claims paid', data })
}

export async function rejectClaim(req, res) {
  const data = await contractService.rejectClaim(req.clinicId, req.params.invoiceId, req.body)
  return sendSuccess(res, { message: 'Claim rejected', data })
}

export async function reopenClaim(req, res) {
  const data = await contractService.reopenClaim(req.clinicId, req.params.invoiceId)
  return sendSuccess(res, { message: 'Claim reopened', data })
}
