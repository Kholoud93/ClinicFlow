import { ApiError } from '../../utils/api-error.js'
import { canReadPatient } from '../clinical-access/clinical-access.js'
import { Patient } from '../patients/patient.model.js'
import { PHOTO_MAX_BYTES, PHOTO_TYPES, isToothNumber } from './specialty-tools.constants.js'
import { ClinicalPhoto, DentalTooth, GrowthMeasurement } from './specialty-tools.model.js'

async function readablePatient({ clinicId, scope }, patientId) {
  const patient = canReadPatient(scope, patientId) ? await Patient.findOne({ _id: patientId, clinicId }) : null
  if (!patient) {
    throw new ApiError(404, 'Patient not found')
  }
  return patient
}

// ---- Dental chart ----

export async function dentalChart(ctx, patientId) {
  await readablePatient(ctx, patientId)
  const teeth = await DentalTooth.find({ clinicId: ctx.clinicId, patientId }).sort({ tooth: 1 })
  return teeth.map((tooth) => tooth.toSafeObject())
}

/** Sets one tooth. A tooth with no status and no note is healthy, so its row is removed. */
export async function setTooth(ctx, patientId, tooth, { status = '', note = '' }) {
  if (!isToothNumber(tooth)) {
    throw new ApiError(400, 'Not a tooth number')
  }
  await readablePatient(ctx, patientId)
  const filter = { clinicId: ctx.clinicId, patientId, tooth }
  if (!status && !note.trim()) {
    await DentalTooth.deleteOne(filter)
    return { tooth, status: '', note: '', updatedByName: ctx.user.fullName, updatedAt: new Date() }
  }
  const saved = await DentalTooth.findOneAndUpdate(
    filter,
    { $set: { status, note, updatedByName: ctx.user.fullName } },
    { upsert: true, new: true, runValidators: true },
  )
  return saved.toSafeObject()
}

// ---- Before / after photos ----

// Checks the first bytes too, so a file can't pretend to be an image.
function looksLike(contentType, data) {
  if (contentType === 'image/jpeg') return data[0] === 0xff && data[1] === 0xd8
  if (contentType === 'image/png') return data.subarray(0, 4).toString('hex') === '89504e47'
  if (contentType === 'image/webp') return data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP'
  return false
}

export async function addPhoto(ctx, input, contentType, data) {
  if (!PHOTO_TYPES.includes(contentType) || !Buffer.isBuffer(data) || !data.length || !looksLike(contentType, data)) {
    throw new ApiError(400, 'Send a JPEG, PNG or WebP image')
  }
  if (data.length > PHOTO_MAX_BYTES) {
    throw new ApiError(413, 'The photo is too large')
  }
  const patient = await readablePatient(ctx, input.patientId)
  const photo = await ClinicalPhoto.create({
    clinicId: ctx.clinicId,
    patientId: patient._id,
    area: input.area ?? '',
    stage: input.stage,
    takenOn: input.takenOn,
    notes: input.notes ?? '',
    contentType,
    size: data.length,
    data,
    addedByName: ctx.user.fullName,
  })
  return photo.toSafeObject()
}

export async function listPhotos(ctx, patientId) {
  await readablePatient(ctx, patientId)
  const photos = await ClinicalPhoto.find({ clinicId: ctx.clinicId, patientId }).sort({ takenOn: -1, createdAt: -1 }).limit(300)
  return photos.map((photo) => photo.toSafeObject())
}

async function findPhoto(ctx, photoId, withData = false) {
  const query = ClinicalPhoto.findOne({ _id: photoId, clinicId: ctx.clinicId })
  const photo = await (withData ? query.select('+data') : query)
  if (!photo || !canReadPatient(ctx.scope, photo.patientId)) {
    throw new ApiError(404, 'Photo not found')
  }
  return photo
}

export async function photoImage(ctx, photoId) {
  const photo = await findPhoto(ctx, photoId, true)
  return { contentType: photo.contentType, data: photo.data, patientId: photo.patientId.toString() }
}

export async function removePhoto(ctx, photoId) {
  const photo = await findPhoto(ctx, photoId)
  await photo.deleteOne()
  return photo.toSafeObject()
}

// ---- Child growth ----

/** Whole months between two YYYY-MM-DD days, or null when the birth date is unknown. */
export function ageInMonths(dateOfBirth, on) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth ?? '')) return null
  const [by, bm, bd] = dateOfBirth.split('-').map(Number)
  const [y, m, d] = on.split('-').map(Number)
  const months = (y - by) * 12 + (m - bm) - (d < bd ? 1 : 0)
  return months >= 0 ? months : null
}

function growthObject(entry, dateOfBirth) {
  const bmi = entry.weightKg && entry.heightCm ? Math.round((entry.weightKg / (entry.heightCm / 100) ** 2) * 10) / 10 : null
  return {
    id: entry._id.toString(),
    patientId: entry.patientId.toString(),
    takenOn: entry.takenOn,
    ageMonths: ageInMonths(dateOfBirth, entry.takenOn),
    weightKg: entry.weightKg,
    heightCm: entry.heightCm,
    headCm: entry.headCm,
    bmi,
    notes: entry.notes,
    recordedByName: entry.recordedByName,
  }
}

export async function listGrowth(ctx, patientId) {
  const patient = await readablePatient(ctx, patientId)
  const entries = await GrowthMeasurement.find({ clinicId: ctx.clinicId, patientId }).sort({ takenOn: 1, createdAt: 1 })
  return {
    dateOfBirth: patient.dateOfBirth,
    gender: patient.gender,
    entries: entries.map((entry) => growthObject(entry, patient.dateOfBirth)),
  }
}

export async function addGrowth(ctx, input) {
  if (input.weightKg == null && input.heightCm == null && input.headCm == null) {
    throw new ApiError(400, 'Enter at least one measurement')
  }
  const patient = await readablePatient(ctx, input.patientId)
  const entry = await GrowthMeasurement.create({
    clinicId: ctx.clinicId,
    patientId: patient._id,
    takenOn: input.takenOn,
    weightKg: input.weightKg ?? null,
    heightCm: input.heightCm ?? null,
    headCm: input.headCm ?? null,
    notes: input.notes ?? '',
    recordedByName: ctx.user.fullName,
  })
  return growthObject(entry, patient.dateOfBirth)
}

export async function removeGrowth(ctx, entryId) {
  const entry = await GrowthMeasurement.findOne({ _id: entryId, clinicId: ctx.clinicId })
  if (!entry || !canReadPatient(ctx.scope, entry.patientId)) {
    throw new ApiError(404, 'Measurement not found')
  }
  await entry.deleteOne()
  return { id: entry._id.toString(), patientId: entry.patientId.toString() }
}
