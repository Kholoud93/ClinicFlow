import mongoose from 'mongoose'
import { clinicProfile } from '../constants/clinic-types.js'
import { permissionsFor } from '../constants/permissions.js'
import { CLINIC_STATUS, MEMBERSHIP_STATUS } from '../constants/roles.js'
import { Clinic } from '../modules/clinics/clinic.model.js'
import { Membership } from '../modules/memberships/membership.model.js'
import { ApiError } from '../utils/api-error.js'
import { asyncHandler } from '../utils/async-handler.js'

export const requireClinicContext = asyncHandler(async (req, _res, next) => {
  const clinicId = req.headers['x-clinic-id'] || req.query.clinicId
  if (!clinicId || !mongoose.Types.ObjectId.isValid(String(clinicId))) {
    throw new ApiError(400, 'Active clinic is required')
  }

  const membership = await Membership.findOne({
    userId: req.user._id,
    clinicId,
    status: MEMBERSHIP_STATUS.ACTIVE,
  })

  if (!membership) {
    throw new ApiError(403, 'You are not a member of this clinic')
  }

  const clinic = await Clinic.findById(clinicId)
  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }

  if (clinic.status === CLINIC_STATUS.SUSPENDED && !req.user.isPlatformAdmin) {
    throw new ApiError(403, 'Clinic is suspended')
  }

  req.clinic = clinic
  req.membership = membership
  req.clinicId = clinic._id
  next()
})

export function requireClinicRoles(...roles) {
  return (req, _res, next) => {
    if (!req.membership || !roles.includes(req.membership.role)) {
      next(new ApiError(403, 'Insufficient clinic permissions'))
      return
    }
    next()
  }
}

/** The signed-in member's permissions in the active clinic. */
export function memberPermissions(req) {
  return permissionsFor(req.clinic, req.membership?.role)
}

/** Lets the request through when the member has any of these permissions. */
export function requirePermission(...permissions) {
  return (req, _res, next) => {
    const granted = req.membership ? memberPermissions(req) : []
    if (!permissions.some((item) => granted.includes(item))) {
      next(new ApiError(403, 'Insufficient clinic permissions'))
      return
    }
    next()
  }
}

/** Reads need `<area>.view`, changes need `<area>.edit`. */
export function requireAreaAccess(area) {
  return (req, res, next) => {
    const permission = req.method === 'GET' ? `${area}.view` : `${area}.edit`
    requirePermission(permission)(req, res, next)
  }
}

export function requireClinicFeature(feature) {
  return (req, _res, next) => {
    const profile = clinicProfile(req.clinic?.type)
    if (!profile.features.includes(feature)) {
      next(new ApiError(404, 'This clinic type does not include that feature'))
      return
    }
    next()
  }
}

export function requirePlatformAdmin(req, _res, next) {
  if (!req.user?.isPlatformAdmin) {
    next(new ApiError(403, 'Platform admin access required'))
    return
  }
  next()
}
