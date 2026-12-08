import { sendSuccess } from '../../utils/response.js'
import { DEFAULT_ROLE_PERMISSIONS, EDITABLE_ROLES, PERMISSIONS, normalizePermissions, permissionsFor } from '../../constants/permissions.js'
import { CLINIC_ROLE } from '../../constants/roles.js'
import { memberPermissions } from '../../middleware/clinic-context.js'
import { ApiError } from '../../utils/api-error.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { clinicProfile } from '../../constants/clinic-types.js'
import * as clinicService from './clinic.service.js'
import { isPublicDemoBuild } from '../demo/public-demo.js'
import { exportClinic } from '../clinic-export/clinic-export.service.js'

export async function create(req, res) {
  const data = await clinicService.createClinic(req.user, req.body, { publicDemo: isPublicDemoBuild(req) })
  return sendSuccess(res, { status: 201, message: 'Clinic created successfully', data })
}

export async function getCurrent(req, res) {
  const clinic = await clinicService.getClinic(req.clinic)
  // The signed-in member's role, so the app can show role-specific pages.
  const data = { ...clinic, myRole: req.membership.role, myPermissions: memberPermissions(req) }
  return sendSuccess(res, { message: 'Clinic details', data })
}

export async function updateCurrent(req, res) {
  const data = await clinicService.updateClinic(req.clinic, req.body)
  return sendSuccess(res, { message: 'Clinic updated successfully', data })
}

export async function getSettings(req, res) {
  const data = await clinicService.getClinic(req.clinic)
  return sendSuccess(res, { message: 'Clinic settings', data })
}

function permissionTable(clinic) {
  const shared = [CLINIC_ROLE.ADMIN, CLINIC_ROLE.RECEPTIONIST, CLINIC_ROLE.ACCOUNTANT]
  const clinicianRoles = clinicProfile(clinic.type).clinicianRoles ?? []
  const roles = EDITABLE_ROLES.filter((role) => shared.includes(role) || clinicianRoles.includes(role))
  return {
    permissions: PERMISSIONS,
    roles: roles.map((role) => ({
      role,
      permissions: permissionsFor(clinic, role),
      defaults: DEFAULT_ROLE_PERMISSIONS[role],
      custom: Boolean(clinic.rolePermissions?.get(role)),
    })),
  }
}

export async function getPermissions(req, res) {
  return sendSuccess(res, { message: 'Role permissions', data: permissionTable(req.clinic) })
}

export async function updateRolePermissions(req, res) {
  const { role } = req.params
  // An admin cannot change what admins may do; only the owner can.
  if (role === CLINIC_ROLE.ADMIN && req.membership.role !== CLINIC_ROLE.OWNER) {
    throw new ApiError(403, 'Only the clinic owner can change admin permissions')
  }
  const clinic = req.clinic
  if (!clinic.rolePermissions) clinic.rolePermissions = new Map()
  if (req.body.permissions === null) {
    clinic.rolePermissions.delete(role)
  } else {
    clinic.rolePermissions.set(role, normalizePermissions(req.body.permissions))
  }
  clinic.markModified('rolePermissions')
  await clinic.save()
  await audit(req, 'permissions.update')
  return sendSuccess(res, { message: 'Role permissions saved', data: permissionTable(clinic) })
}

/** The owner's full copy of the clinic's data, as a ZIP download. */
export async function exportAll(req, res) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: req.clinic.timezone || 'Africa/Cairo' }).format(new Date())
  const name = `eyadix-${req.clinic.slug || 'clinic'}-${day}.zip`
  res.status(200)
  res.setHeader('Content-Type', 'application/zip')
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`)
  res.setHeader('Cache-Control', 'no-store')
  await audit(req, 'clinic.export')
  try {
    await exportClinic(req.clinic, res)
    res.end()
  } catch (error) {
    // Headers are already sent: cut the download so a broken file is not mistaken for a full one.
    console.error('[export] failed', error.message)
    res.destroy(error)
  }
}
