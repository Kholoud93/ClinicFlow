import { sendSuccess } from '../../utils/response.js'
import * as packageService from './package.service.js'

export async function create(req, res) {
  const data = await packageService.createPackage(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Package created', data })
}

export async function list(req, res) {
  const result = await packageService.listPackages(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Packages retrieved', data: result.items, meta: result.meta })
}

export async function update(req, res) {
  const data = await packageService.updatePackage(req.clinicId, req.params.packageId, req.body)
  return sendSuccess(res, { message: 'Package updated', data })
}

export async function remove(req, res) {
  const data = await packageService.deletePackage(req.clinicId, req.params.packageId)
  return sendSuccess(res, { message: 'Package deleted', data })
}

export async function removeEnrollment(req, res) {
  const data = await packageService.deleteEnrollment(req.clinicId, req.params.enrollmentId)
  return sendSuccess(res, { message: 'Package assignment deleted', data })
}

export async function createEnrollment(req, res) {
  const data = await packageService.createEnrollment(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Package assigned', data })
}

export async function listEnrollments(req, res) {
  const result = await packageService.listEnrollments(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Patient packages retrieved', data: result.items, meta: result.meta })
}

export async function useEnrollment(req, res) {
  const data = await packageService.useEnrollment(req.clinicId, req.params.enrollmentId)
  return sendSuccess(res, { message: 'Session used', data })
}
