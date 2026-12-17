import { Router } from 'express'
import { CLINIC_ROLE } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as clinicController from './clinic.controller.js'
import { createClinicSchema, rolePermissionsSchema, updateClinicSchema } from './clinic.validation.js'
import { keepDemoAccount, keepDemoClinic, reserveDemoNames } from '../demo/public-demo.js'

export const clinicRouter = Router()

clinicRouter.use(authenticate)

clinicRouter.post('/', keepDemoAccount, reserveDemoNames, validate(createClinicSchema), asyncHandler(clinicController.create))
clinicRouter.get('/current', requireClinicContext, asyncHandler(clinicController.getCurrent))
clinicRouter.get('/current/settings', requireClinicContext, asyncHandler(clinicController.getSettings))
clinicRouter.patch(
  '/current',
  requireClinicContext,
  requirePermission('settings.edit'),
  keepDemoClinic,
  validate(updateClinicSchema),
  asyncHandler(clinicController.updateCurrent),
)

// A full copy of the clinic's data (patients, records, money, photos), for the owner only.
clinicRouter.get('/current/export', requireClinicContext, requireClinicRoles(CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN), asyncHandler(clinicController.exportAll))

// Who may do what. Managed by owners and admins only, so nobody can grant themselves access.
clinicRouter.get(
  '/current/permissions',
  requireClinicContext,
  requireClinicRoles(CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN),
  asyncHandler(clinicController.getPermissions),
)
clinicRouter.put(
  '/current/permissions/:role',
  requireClinicContext,
  requireClinicRoles(CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN),
  keepDemoClinic,
  validate(rolePermissionsSchema),
  asyncHandler(clinicController.updateRolePermissions),
)
