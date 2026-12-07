import { ApiError } from '../../utils/api-error.js'
import { canReadPatient } from '../clinical-access/clinical-access.js'
import { Patient } from '../patients/patient.model.js'
import { FILE_MAX_BYTES, FILE_TYPES } from './patient-file.constants.js'
import { PatientFile } from './patient-file.model.js'

async function readablePatient({ clinicId, scope }, patientId) {
  const patient = canReadPatient(scope, patientId) ? await Patient.findOne({ _id: patientId, clinicId }) : null
  if (!patient) {
    throw new ApiError(404, 'Patient not found')
  }
  return patient
}

// Checks the first bytes too, so a file can't pretend to be a PDF or an image.
function looksLike(contentType, data) {
  if (contentType === 'application/pdf') return data.subarray(0, 5).toString('latin1') === '%PDF-'
  if (contentType === 'image/jpeg') return data[0] === 0xff && data[1] === 0xd8
  if (contentType === 'image/png') return data.subarray(0, 4).toString('hex') === '89504e47'
  if (contentType === 'image/webp') return data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP'
  return false
}

export async function addFile(ctx, input, contentType, data) {
  if (!FILE_TYPES.includes(contentType) || !Buffer.isBuffer(data) || !data.length || !looksLike(contentType, data)) {
    throw new ApiError(400, 'Send a PDF or an image (JPEG, PNG or WebP)')
  }
  if (data.length > FILE_MAX_BYTES) {
    throw new ApiError(413, 'The file is too large')
  }
  const patient = await readablePatient(ctx, input.patientId)
  const file = await PatientFile.create({
    clinicId: ctx.clinicId,
    patientId: patient._id,
    category: input.category,
    title: input.title,
    documentDate: input.documentDate,
    notes: input.notes ?? '',
    fileName: input.fileName ?? '',
    contentType,
    size: data.length,
    data,
    addedByName: ctx.user.fullName,
  })
  return file.toSafeObject()
}

export async function listFiles(ctx, patientId) {
  await readablePatient(ctx, patientId)
  const files = await PatientFile.find({ clinicId: ctx.clinicId, patientId }).sort({ documentDate: -1, createdAt: -1 }).limit(500)
  return files.map((file) => file.toSafeObject())
}

async function findFile(ctx, fileId, withData = false) {
  const query = PatientFile.findOne({ _id: fileId, clinicId: ctx.clinicId })
  const file = await (withData ? query.select('+data') : query)
  if (!file || !canReadPatient(ctx.scope, file.patientId)) {
    throw new ApiError(404, 'File not found')
  }
  return file
}

export async function fileContent(ctx, fileId) {
  const file = await findFile(ctx, fileId, true)
  return { contentType: file.contentType, data: file.data, fileName: file.fileName || file.title, patientId: file.patientId.toString() }
}

export async function removeFile(ctx, fileId) {
  const file = await findFile(ctx, fileId)
  await file.deleteOne()
  return file.toSafeObject()
}
