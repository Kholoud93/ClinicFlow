import { sendSuccess } from '../../utils/response.js'
import * as pad from './prescription-pad.service.js'

function sendImage(res, found) {
  res.set({
    'Content-Type': found.contentType,
    // Never kept by the browser: a new pad must show at once, the address is the same
    // for every clinic, and a signature must be checked against whoever asks each time.
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  return res.send(found.data)
}

export async function get(req, res) {
  return sendSuccess(res, { message: 'Prescription pad', data: await pad.getPad(req.clinicId) })
}

export async function background(req, res) {
  return sendImage(res, await pad.image(req.clinicId, 'background'))
}

export async function signature(req, res) {
  return sendImage(res, await pad.signatureImage(req.clinicId, req.membership, req.user, req.params.doctorId))
}

export async function setBackground(req, res) {
  return sendSuccess(res, { message: 'Pad saved', data: await pad.setBackground(req.clinicId, req.body.image) })
}

export async function removeBackground(req, res) {
  return sendSuccess(res, { message: 'Pad removed', data: await pad.removeBackground(req.clinicId) })
}

export async function setLayout(req, res) {
  return sendSuccess(res, { message: 'Layout saved', data: await pad.setLayout(req.clinicId, req.body.layout) })
}

export async function setSignature(req, res) {
  return sendSuccess(res, { message: 'Signature saved', data: await pad.setSignature(req.clinicId, req.user, req.body.image) })
}

export async function removeSignature(req, res) {
  return sendSuccess(res, { message: 'Signature removed', data: await pad.removeSignature(req.clinicId, req.user) })
}
