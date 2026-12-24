import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireAreaAccess, requireClinicContext, requireClinicRoles, requirePermission } from '../../middleware/clinic-context.js'
import { CLINIC_ROLE } from '../../constants/roles.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as appointmentController from './appointment.controller.js'
import {
  appointmentIdSchema,
  availabilitySchema,
  absencesSchema,
  cancelAppointmentSchema,
  cancelDaySchema,
  closeAbsencesSchema,
  createAppointmentSchema,
  createSeriesSchema,
  daySchema,
  depositSchema,
  followUpSchema,
  importAppointmentsSchema,
  listAppointmentsSchema,
  pulsesSchema,
  statusSchema,
  updateAppointmentSchema,
} from './appointment.validation.js'
import { keepDemoClinic } from '../demo/public-demo.js'

export const appointmentRouter = Router()

appointmentRouter.use(authenticate, requireClinicContext, requireAreaAccess('appointments'))

appointmentRouter.get('/availability', validate(availabilitySchema), asyncHandler(appointmentController.availability))
appointmentRouter.get('/day', validate(daySchema), asyncHandler(appointmentController.day))
appointmentRouter.get('/day-off', validate(absencesSchema), asyncHandler(appointmentController.dayOffPreview))
appointmentRouter.post('/day-off', requirePermission('appointments.edit'), validate(cancelDaySchema), asyncHandler(appointmentController.cancelDay))
appointmentRouter.get('/days-off', asyncHandler(appointmentController.daysOff))
appointmentRouter.post('/day-off/undo', requirePermission('appointments.edit'), validate(cancelDaySchema), asyncHandler(appointmentController.undoDayOff))
appointmentRouter.post('/absences/close', validate(closeAbsencesSchema), asyncHandler(appointmentController.closeAbsences))
appointmentRouter.get('/absences', validate(absencesSchema), asyncHandler(appointmentController.absences))
appointmentRouter.get('/follow-ups', asyncHandler(appointmentController.followUps))
appointmentRouter.get('/online-requests', asyncHandler(appointmentController.onlineRequests))
appointmentRouter.get('/', validate(listAppointmentsSchema), asyncHandler(appointmentController.list))
appointmentRouter.post('/', validate(createAppointmentSchema), asyncHandler(appointmentController.create))
// Owner and admin only: it books for every clinician at once.
appointmentRouter.post('/import', requireClinicRoles(CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN), requirePermission('patients.import'), validate(importAppointmentsSchema), asyncHandler(appointmentController.importAll))
appointmentRouter.post('/series', validate(createSeriesSchema), asyncHandler(appointmentController.createSeries))
appointmentRouter.get('/:appointmentId', validate(appointmentIdSchema), asyncHandler(appointmentController.getById))
appointmentRouter.patch('/:appointmentId', validate(updateAppointmentSchema), asyncHandler(appointmentController.update))
appointmentRouter.patch('/:appointmentId/pulses', requirePermission('appointments.edit'), validate(pulsesSchema), asyncHandler(appointmentController.pulses))
appointmentRouter.put('/:appointmentId/deposit', requirePermission('billing.edit'), validate(depositSchema), asyncHandler(appointmentController.deposit))
appointmentRouter.patch('/:appointmentId/status', validate(statusSchema), asyncHandler(appointmentController.changeStatus))
appointmentRouter.delete('/:appointmentId', requirePermission('appointments.delete'), validate(appointmentIdSchema), asyncHandler(appointmentController.remove))
appointmentRouter.post('/:appointmentId/cancel', validate(cancelAppointmentSchema), asyncHandler(appointmentController.cancel))
appointmentRouter.post('/:appointmentId/remind', keepDemoClinic, validate(appointmentIdSchema), asyncHandler(appointmentController.remind))
appointmentRouter.patch('/:appointmentId/follow-up', validate(followUpSchema), asyncHandler(appointmentController.followUp))
appointmentRouter.post('/:appointmentId/confirmation-sent', validate(appointmentIdSchema), asyncHandler(appointmentController.confirmationSent))
appointmentRouter.post('/:appointmentId/whatsapp-reminded', validate(appointmentIdSchema), asyncHandler(appointmentController.whatsappReminded))
appointmentRouter.post('/:appointmentId/absence-messaged', validate(appointmentIdSchema), asyncHandler(appointmentController.absenceMessaged))
