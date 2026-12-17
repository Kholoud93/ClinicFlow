import { CLINIC_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { createClinicWithOwner } from '../auth/auth.service.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Clinic } from './clinic.model.js'

export async function createClinic(user, input, options) {
  return createClinicWithOwner(user, input, options)
}

export async function getClinic(clinic) {
  return clinic.toSafeObject()
}

export async function updateClinic(clinic, input) {
  const { type: _type, applyHoursToDoctors, ...rest } = input
  Object.assign(clinic, rest)
  await clinic.save()
  // The clinic's hours are every clinician's schedule unless one is changed on its own.
  if (applyHoursToDoctors && rest.workingHours) {
    await Doctor.updateMany({ clinicId: clinic._id }, { $set: { workingHours: rest.workingHours } })
  }
  return clinic.toSafeObject()
}

export async function getPublicClinicBySlug(slug) {
  const clinic = await Clinic.findOne({ slug: slug.toLowerCase() })
  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }
  if (clinic.status === CLINIC_STATUS.SUSPENDED) {
    throw new ApiError(403, 'Online booking is paused for this clinic')
  }
  return clinic
}

