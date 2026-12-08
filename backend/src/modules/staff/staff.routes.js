import { Router } from 'express'
import { STAFF_MANAGE_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as staffController from './staff.controller.js'
import {
  createStaffSchema,
  listStaffSchema,
  staffIdSchema,
  updateStaffSchema,
} from './staff.validation.js'
import { keepDemoClinic, reserveDemoNames } from '../demo/public-demo.js'

export const staffRouter = Router()

staffRouter.use(authenticate, requireClinicContext, requireClinicRoles(...STAFF_MANAGE_ROLES))

staffRouter.get('/', validate(listStaffSchema), asyncHandler(staffController.list))
staffRouter.post('/', keepDemoClinic, reserveDemoNames, validate(createStaffSchema), asyncHandler(staffController.create))
staffRouter.patch('/:membershipId', keepDemoClinic, validate(updateStaffSchema), asyncHandler(staffController.update))
staffRouter.delete('/:membershipId', keepDemoClinic, validate(staffIdSchema), asyncHandler(staffController.remove))
