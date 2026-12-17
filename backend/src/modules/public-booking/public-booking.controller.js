import { sendSuccess } from '../../utils/response.js'
import * as publicBookingService from './public-booking.service.js'

export async function getClinic(req, res) {
  const data = await publicBookingService.getPublicClinic(req.params.slug)
  return sendSuccess(res, { message: 'Clinic public profile', data })
}

export async function getSpecialties(req, res) {
  const data = await publicBookingService.getPublicSpecialties(req.params.slug)
  return sendSuccess(res, { message: 'Clinic specialties', data })
}

export async function getServices(req, res) {
  const data = await publicBookingService.getPublicServices(req.params.slug)
  return sendSuccess(res, { message: 'Clinic services', data })
}

export async function getDoctors(req, res) {
  const data = await publicBookingService.getPublicDoctors(req.params.slug, req.query.specialtyId)
  return sendSuccess(res, { message: 'Clinic doctors', data })
}

export async function getDoctor(req, res) {
  const data = await publicBookingService.getPublicDoctor(req.params.slug, req.params.doctorId)
  return sendSuccess(res, { message: 'Doctor public profile', data })
}

export async function getSlots(req, res) {
  const data = await publicBookingService.getPublicSlots(req.params.slug, req.query)
  return sendSuccess(res, { message: 'Available slots', data })
}

export async function createBooking(req, res) {
  const data = await publicBookingService.createPublicBooking(req.params.slug, req.body)
  return sendSuccess(res, { status: 201, message: 'Booking request created successfully', data })
}

export async function getConfirmation(req, res) {
  const data = await publicBookingService.getPublicBookingConfirmation(req.params.reference)
  return sendSuccess(res, { message: 'Booking confirmation', data })
}

export async function getTestSlots(req, res) {
  const data = await publicBookingService.getPublicTestSlots(req.params.slug, req.query)
  return sendSuccess(res, { message: 'Available test times', data })
}

export async function createTestBooking(req, res) {
  const data = await publicBookingService.createPublicTestBooking(req.params.slug, req.body)
  return sendSuccess(res, { status: 201, message: 'Test booking request created successfully', data })
}
