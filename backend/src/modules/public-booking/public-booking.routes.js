import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as publicBookingController from './public-booking.controller.js'
import {
  publicBookSchema,
  publicDoctorSchema,
  publicDoctorsSchema,
  publicSlotsSchema,
  publicTestBookSchema,
  publicTestSlotsSchema,
  referenceSchema,
  slugSchema,
} from './public-booking.validation.js'

export const publicBookingRouter = Router()

const bookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many booking requests', errors: [] },
})

publicBookingRouter.get('/clinics/:slug', validate(slugSchema), asyncHandler(publicBookingController.getClinic))
publicBookingRouter.get('/clinics/:slug/specialties', validate(slugSchema), asyncHandler(publicBookingController.getSpecialties))
publicBookingRouter.get('/clinics/:slug/services', validate(slugSchema), asyncHandler(publicBookingController.getServices))
publicBookingRouter.get('/clinics/:slug/doctors', validate(publicDoctorsSchema), asyncHandler(publicBookingController.getDoctors))
publicBookingRouter.get('/clinics/:slug/doctors/:doctorId', validate(publicDoctorSchema), asyncHandler(publicBookingController.getDoctor))
publicBookingRouter.get('/clinics/:slug/slots', validate(publicSlotsSchema), asyncHandler(publicBookingController.getSlots))
publicBookingRouter.post(
  '/clinics/:slug/bookings',
  bookingLimiter,
  validate(publicBookSchema),
  asyncHandler(publicBookingController.createBooking),
)
publicBookingRouter.get('/clinics/:slug/test-slots', validate(publicTestSlotsSchema), asyncHandler(publicBookingController.getTestSlots))
publicBookingRouter.post(
  '/clinics/:slug/test-bookings',
  bookingLimiter,
  validate(publicTestBookSchema),
  asyncHandler(publicBookingController.createTestBooking),
)
publicBookingRouter.get('/bookings/:reference', validate(referenceSchema), asyncHandler(publicBookingController.getConfirmation))
