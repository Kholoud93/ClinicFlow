import { sendSuccess } from '../../utils/response.js'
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
  return sendSuccess(res, { message: 'Payment deleted', data })
}

export async function refund(req, res) {
  const data = await paymentService.refundPayment(req.clinicId, req.params.paymentId, req.body)
  return sendSuccess(res, { status: 201, message: 'Refund recorded', data })
}
