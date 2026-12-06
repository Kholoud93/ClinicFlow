import { sendSuccess } from '../../utils/response.js'
import * as portalService from './portal.service.js'

export async function queueDisplay(req, res) {
  const data = await portalService.queueDisplay(req.params.token)
  return sendSuccess(res, { message: 'Queue', data })
}

export async function createQueueDisplay(req, res) {
  const data = await portalService.createQueueDisplay(req.clinic)
  return sendSuccess(res, { status: 201, message: 'Waiting-room screen link created', data })
}

export async function removeQueueDisplay(req, res) {
  const data = await portalService.removeQueueDisplay(req.clinic)
  return sendSuccess(res, { message: 'Waiting-room screen turned off', data })
}

export async function getVisit(req, res) {
  const data = await portalService.getVisit(req.params.token)
  return sendSuccess(res, { message: 'Visit', data })
}

export async function confirmVisit(req, res) {
  const data = await portalService.confirmVisit(req.params.token)
  return sendSuccess(res, { message: 'Visit confirmed', data })
}

export async function cancelVisit(req, res) {
  const data = await portalService.cancelVisit(req.params.token)
  return sendSuccess(res, { message: 'Visit cancelled', data })
}

export async function updateDetails(req, res) {
  const data = await portalService.updateDetails(req.params.token, req.body)
  return sendSuccess(res, { message: 'Details saved', data })
}
