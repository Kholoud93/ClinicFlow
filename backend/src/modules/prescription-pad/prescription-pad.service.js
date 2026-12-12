import mongoose from 'mongoose'
import { CLINIC_ROLE } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { parseImageDataUrl } from '../../utils/image-upload.js'
import { Clinic } from '../clinics/clinic.model.js'
import { findClinicianForUser } from '../doctors/doctor.service.js'
import { requirePrescriber } from '../prescriptions/prescription.service.js'
import { PadImage } from './pad-image.model.js'

// Sent already shrunk by the app; these only stop an oversized upload.
export const BACKGROUND_MAX_BYTES = 700 * 1024
export const SIGNATURE_MAX_BYTES = 400 * 1024

/**
 * Where each part is written, in percent of the page: x from the left, y from the top.
 * The defaults fit a pad whose details box sits at the top right and whose writing space
 * is the right two thirds of the page.
 */
export const DEFAULT_LAYOUT = {
  name: { x: 52, y: 25.4 },
  date: { x: 46.5, y: 27.8 },
  diagnosis: { x: 47.5, y: 30.3 },
  notes: { x: 44.5, y: 32.7 },
  body: { x: 37, y: 37, w: 57, h: 44 },
  signature: { x: 62, y: 82, w: 30 },
}

export async function getPad(clinicId) {
  const [clinic, images] = await Promise.all([
    Clinic.findById(clinicId).select('+prescriptionPadLayout'),
    PadImage.find({ clinicId }).select('kind doctorId updatedAt'),
  ])
  const background = images.find((image) => image.kind === 'background')
  return {
    // The time it changed, so the app shows the new one at once.
    background: background ? background.updatedAt.getTime() : null,
    layout: clinic?.prescriptionPadLayout ?? DEFAULT_LAYOUT,
    signatures: Object.fromEntries(images.filter((image) => image.kind === 'signature').map((image) => [image.doctorId.toString(), image.updatedAt.getTime()])),
  }
}

export async function setBackground(clinicId, dataUrl) {
  const { contentType, data } = parseImageDataUrl(dataUrl, BACKGROUND_MAX_BYTES)
  await PadImage.findOneAndUpdate({ clinicId, kind: 'background', doctorId: null }, { contentType, data }, { upsert: true })
  return getPad(clinicId)
}

export async function removeBackground(clinicId) {
  await PadImage.deleteOne({ clinicId, kind: 'background', doctorId: null })
  return getPad(clinicId)
}

export async function setLayout(clinicId, layout) {
  await Clinic.updateOne({ _id: clinicId }, { prescriptionPadLayout: layout })
  return getPad(clinicId)
}

/** A prescriber's signature and stamp are their own: only they put them on their prescriptions. */
export async function setSignature(clinicId, user, dataUrl) {
  const doctor = await requirePrescriber(clinicId, user)
  const { contentType, data } = parseImageDataUrl(dataUrl, SIGNATURE_MAX_BYTES)
  await PadImage.findOneAndUpdate({ clinicId, kind: 'signature', doctorId: doctor._id }, { contentType, data }, { upsert: true })
  return getPad(clinicId)
}

export async function removeSignature(clinicId, user) {
  const doctor = await requirePrescriber(clinicId, user)
  await PadImage.deleteOne({ clinicId, kind: 'signature', doctorId: doctor._id })
  return getPad(clinicId)
}

/**
 * A signature and stamp are sensitive: a clinician reads only their own; the owner
 * and admin read every prescriber's, to print the clinic's prescriptions.
 */
export async function signatureImage(clinicId, membership, user, doctorId) {
  if (![CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN].includes(membership?.role)) {
    const own = await findClinicianForUser(clinicId, user)
    if (!own || own._id.toString() !== String(doctorId)) throw new ApiError(404, 'Image not found')
  }
  return image(clinicId, 'signature', doctorId)
}

export async function image(clinicId, kind, doctorId = null) {
  if (doctorId !== null && !mongoose.isValidObjectId(doctorId)) throw new ApiError(404, 'Image not found')
  const found = await PadImage.findOne({ clinicId, kind, doctorId })
  if (!found) throw new ApiError(404, 'Image not found')
  return found
}
