import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import * as paymentService from './payment.service.js'

export async function create(req, res) {
  const data = await paymentService.createPayment(req.clinicId, req.body)
  return sendSuccess(res, { status: 201, message: 'Payment recorded successfully', data })
}

export async function list(req, res) {
  const result = await paymentService.listPayments(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Payments retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await paymentService.getPayment(req.clinicId, req.params.paymentId)
  return sendSuccess(res, { message: 'Payment details', data })
}

export async function remove(req, res) {
  const data = await paymentService.deletePayment(req.clinicId, req.params.paymentId)
  await audit(req, 'payment.delete', { entityId: data.id })
  return sendSuccess(res, { message: 'Payment deleted', data })
}
