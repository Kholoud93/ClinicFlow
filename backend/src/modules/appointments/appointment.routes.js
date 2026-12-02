import { Router } from 'express'
import { CLINICAL_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as appointmentController from './appointment.controller.js'
import {
  appointmentIdSchema,
  availabilitySchema,
  createAppointmentSchema,
  listAppointmentsSchema,
  statusSchema,
  updateAppointmentSchema,
} from './appointment.validation.js'

export const appointmentRouter = Router()

appointmentRouter.use(authenticate, requireClinicContext, requireClinicRoles(...CLINICAL_ROLES))

appointmentRouter.get('/availability', validate(availabilitySchema), asyncHandler(appointmentController.availability))
appointmentRouter.get('/', validate(listAppointmentsSchema), asyncHandler(appointmentController.list))
appointmentRouter.post('/', validate(createAppointmentSchema), asyncHandler(appointmentController.create))
appointmentRouter.get('/:appointmentId', validate(appointmentIdSchema), asyncHandler(appointmentController.getById))
appointmentRouter.patch('/:appointmentId', validate(updateAppointmentSchema), asyncHandler(appointmentController.update))
appointmentRouter.patch('/:appointmentId/status', validate(statusSchema), asyncHandler(appointmentController.changeStatus))
appointmentRouter.post('/:appointmentId/cancel', validate(appointmentIdSchema), asyncHandler(appointmentController.cancel))
