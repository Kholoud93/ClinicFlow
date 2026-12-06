import { BOOKING_SOURCE } from '../../constants/roles.js'
import { clinicToday } from '../../utils/clinic-time.js'
import { sendSuccess } from '../../utils/response.js'
import { sendReminder } from '../reminders/reminder.service.js'
import * as appointmentService from './appointment.service.js'

export async function create(req, res) {
  const data = await appointmentService.createAppointment(req.clinicId, req.body, {
    createdBy: req.user._id,
    source: req.body.source || BOOKING_SOURCE.RECEPTION,
  })
  return sendSuccess(res, { status: 201, message: 'Appointment created successfully', data })
}

export async function createSeries(req, res) {
  const data = await appointmentService.createSeries(req.clinicId, req.body, {
    createdBy: req.user._id,
    source: req.body.source || BOOKING_SOURCE.RECEPTION,
  })
  const message = data.skipped.length
    ? `Booked ${data.created.length} sessions; ${data.skipped.length} could not be booked`
    : `Booked ${data.created.length} sessions`
  return sendSuccess(res, { status: 201, message, data })
}

export async function list(req, res) {
  const result = await appointmentService.listAppointments(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Appointments retrieved', data: result.items, meta: result.meta })
}

export async function day(req, res) {
  const date = req.query.date || clinicToday(req.clinic.timezone)
  const data = await appointmentService.dayBoard(req.clinicId, { date, doctorId: req.query.doctorId })
  return sendSuccess(res, { message: 'Day appointments', data, meta: { date } })
}

export async function getById(req, res) {
  const data = await appointmentService.getAppointment(req.clinicId, req.params.appointmentId)
  return sendSuccess(res, { message: 'Appointment details', data })
}

export async function update(req, res) {
  const data = await appointmentService.updateAppointment(req.clinicId, req.params.appointmentId, req.body, req.user._id, req.membership?.role)
  return sendSuccess(res, { message: 'Appointment updated successfully', data })
}

export async function changeStatus(req, res) {
  const data = await appointmentService.changeAppointmentStatus(
    req.clinicId,
    req.params.appointmentId,
    req.body.status,
    req.user._id,
    req.membership?.role,
  )
  return sendSuccess(res, { message: 'Appointment status updated', data })
}

export async function remove(req, res) {
  const data = await appointmentService.deleteAppointment(req.clinicId, req.params.appointmentId)
  return sendSuccess(res, { message: 'Appointment deleted', data })
}

export async function cancel(req, res) {
  const { appointment, cancelled } = await appointmentService.cancelAppointment(
    req.clinicId,
    req.params.appointmentId,
    req.body?.scope,
    req.membership?.role,
  )
  return sendSuccess(res, { message: 'Appointment cancelled', data: appointment, meta: { cancelled } })
}

export async function remind(req, res) {
  const data = await sendReminder(req.clinic, req.params.appointmentId)
  return sendSuccess(res, { message: 'Reminder sent', data })
}

export async function availability(req, res) {
  const data = await appointmentService.getAvailability(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Availability retrieved', data })
}

export async function followUp(req, res) {
  const data = await appointmentService.setFollowUp(req.clinicId, req.params.appointmentId, req.body)
  return sendSuccess(res, { message: 'Follow-up saved', data })
}

export async function followUps(req, res) {
  const data = await appointmentService.dueFollowUps(req.clinicId, { today: clinicToday(req.clinic.timezone) })
  return sendSuccess(res, { message: 'Follow-ups due', data })
}

export async function whatsappReminded(req, res) {
  const data = await appointmentService.markWhatsappReminded(req.clinicId, req.params.appointmentId)
  return sendSuccess(res, { message: 'WhatsApp reminder noted', data })
}
