import { BOOKING_SOURCE } from '../../constants/roles.js'
import { sendSuccess } from '../../utils/response.js'
import * as appointmentService from './appointment.service.js'

export async function create(req, res) {
  const data = await appointmentService.createAppointment(req.clinicId, req.body, {
    createdBy: req.user._id,
    source: req.body.source || BOOKING_SOURCE.RECEPTION,
  })
  return sendSuccess(res, { status: 201, message: 'Appointment created successfully', data })
}

export async function list(req, res) {
  const result = await appointmentService.listAppointments(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Appointments retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await appointmentService.getAppointment(req.clinicId, req.params.appointmentId)
  return sendSuccess(res, { message: 'Appointment details', data })
}

export async function update(req, res) {
  const data = await appointmentService.updateAppointment(req.clinicId, req.params.appointmentId, req.body)
  return sendSuccess(res, { message: 'Appointment updated successfully', data })
}

export async function changeStatus(req, res) {
  const data = await appointmentService.changeAppointmentStatus(
    req.clinicId,
    req.params.appointmentId,
    req.body.status,
  )
  return sendSuccess(res, { message: 'Appointment status updated', data })
}

export async function cancel(req, res) {
  const data = await appointmentService.changeAppointmentStatus(
    req.clinicId,
    req.params.appointmentId,
    'cancelled',
  )
  return sendSuccess(res, { message: 'Appointment cancelled', data })
}

export async function availability(req, res) {
  const data = await appointmentService.getAvailability(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Availability retrieved', data })
}
