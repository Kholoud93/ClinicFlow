import { BOOKING_SOURCE, CLINIC_ROLE } from '../../constants/roles.js'
import { clinicNow, clinicToday } from '../../utils/clinic-time.js'
import mongoose from 'mongoose'
import { ApiError } from '../../utils/api-error.js'
import { sendSuccess } from '../../utils/response.js'
import { memberPermissions } from '../../middleware/clinic-context.js'
import { canReadPatient, clinicalScope } from '../clinical-access/clinical-access.js'
import { CreditEntry } from '../payments/credit.model.js'
import { setAppointmentDeposit } from '../payments/deposit.service.js'
import { Service } from '../services/service.model.js'
import { sendReminder } from '../reminders/reminder.service.js'
import { Appointment } from './appointment.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import * as appointmentService from './appointment.service.js'
import { importAppointments } from './appointment-import.service.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { env } from '../../config/env.js'

/**
 * Clinicians see only their own appointments. Returns their
 * clinician id (an id matching nothing when they have no profile), or null for everyone else.
 */
async function ownDoctorId(req) {
  const scope = await clinicalScope(req)
  if (!scope.ownPatients) return null
  return String(scope.doctor?._id ?? new mongoose.Types.ObjectId())
}

/** The clinician filter for lists: their own id, or one that matches nothing if they asked for someone else. */
function ownFilter(own, asked) {
  if (!own) return asked
  return !asked || asked === own ? own : String(new mongoose.Types.ObjectId())
}

async function assertOwnAppointment(req) {
  const doctorId = await ownDoctorId(req)
  if (!doctorId) return
  const appointment = await Appointment.findOne({ _id: req.params.appointmentId, clinicId: req.clinicId }).select('doctorId')
  if (appointment && String(appointment.doctorId) !== doctorId) throw new ApiError(404, 'Appointment not found')
}

/**
 * A clinician books and moves visits only under their own name and only for
 * patients already on their care team: a booking would otherwise add any
 * patient to the team and open their whole file.
 */
async function assertClinicianBooking(req, { patientId, doctorId }, { creating = false } = {}) {
  const scope = await clinicalScope(req)
  if (!scope.ownPatients) return
  // A new visit always names them: never a test filed under someone else.
  if (creating && !doctorId) throw new ApiError(403, 'You can only book visits under your own clinician profile')
  if (doctorId && doctorId !== String(scope.doctor?._id)) {
    throw new ApiError(403, 'You can only book visits under your own clinician profile')
  }
  if (patientId && !canReadPatient(scope, patientId)) {
    throw new ApiError(404, 'Patient not found')
  }
}

/**
 * Taking a deposit is handling money, so it needs billing rights as well as booking.
 * Checked before booking, so a deposit that can't be taken never leaves a visit behind.
 */
async function assertCanTakeDeposit(req, deposit, serviceId) {
  if (!(deposit?.amount > 0)) return
  if (!memberPermissions(req).includes('billing.edit')) {
    throw new ApiError(403, 'Insufficient clinic permissions')
  }
  const service = serviceId ? await Service.findOne({ _id: serviceId, clinicId: req.clinicId }).select('currency') : null
  if (service?.currency === 'USD') {
    throw new ApiError(400, 'A deposit is taken in pounds; this session is priced in dollars')
  }
}

/**
 * A deposit refused after booking (the patient's money busy, say): the new visits go too,
 * with any deposit already taken. Deleting gives back a package session a visit used;
 * a visit already in use (a past visit billed on booking) stays. Returns the visits kept.
 */
async function undoBooking(req, visits) {
  const kept = []
  for (const visit of visits) {
    try {
      // By what the balance holds for the visit, not the visit's copy: the deposit may have
      // been written before the step that failed.
      if (await CreditEntry.exists({ clinicId: req.clinicId, appointmentId: visit.id })) {
        await takeDeposit(req, visit.id, { amount: 0, method: visit.deposit?.method ?? 'cash' })
      }
      await appointmentService.deleteAppointment(req.clinicId, visit.id)
    } catch (error) {
      console.error(`[booking] could not undo ${visit.id} after a refused deposit: ${error.message}`)
      kept.push(visit)
    }
  }
  return kept
}

/** Whether the patient's balance still holds a deposit for this visit (an undo that couldn't withdraw it). */
async function holdsDeposit(req, visitId) {
  const entries = await CreditEntry.find({ clinicId: req.clinicId, appointmentId: visitId }).select('kind amount')
  return entries.reduce((sum, item) => sum + (item.kind === 'deposit' ? item.amount : -item.amount), 0) > 0.005
}

// Under the visit's locks, so the visit can't move to another patient while its deposit is saved.
const takeDeposit = (req, appointmentId, deposit) =>
  appointmentService.runOnVisit(req.clinicId, appointmentId, () => setAppointmentDeposit(req.clinicId, appointmentId, deposit, clinicToday(req.clinic.timezone)))

/** Therapists run their own sessions but don't book new ones: the front desk does. */
function assertMayBook(req) {
  if (req.membership?.role === CLINIC_ROLE.THERAPIST) throw new ApiError(403, 'Therapists cannot book new visits')
}

export async function create(req, res) {
  assertMayBook(req)
  await assertClinicianBooking(req, req.body, { creating: true })
  await assertCanTakeDeposit(req, req.body.deposit, req.body.serviceId)
  let data = await appointmentService.createAppointment(req.clinicId, req.body, {
    createdBy: req.user._id,
    source: req.body.source || BOOKING_SOURCE.RECEPTION,
    role: req.membership?.role,
  })
  if (req.body.deposit?.amount > 0) {
    try {
      data = await takeDeposit(req, data.id, req.body.deposit)
    } catch (error) {
      // Booked but couldn't be undone: say so, rather than an error that invites booking again.
      if ((await undoBooking(req, [data])).length) {
        // Kept with its deposit still in the balance: nothing for the desk to record again.
        const refused = !(await holdsDeposit(req, data.id))
        const visit = await appointmentService.getAppointment(req.clinicId, data.id)
        return sendSuccess(res, { status: 201, message: refused ? `Appointment created; the deposit was not taken: ${error.message}` : 'Appointment created successfully', data: refused ? { ...visit, depositRefused: true } : visit })
      }
      throw error
    }
  }
  return sendSuccess(res, { status: 201, message: 'Appointment created successfully', data })
}

export async function createSeries(req, res) {
  assertMayBook(req)
  await assertClinicianBooking(req, req.body, { creating: true })
  await assertCanTakeDeposit(req, req.body.deposit, req.body.serviceId)
  const data = await appointmentService.createSeries(req.clinicId, req.body, {
    createdBy: req.user._id,
    source: req.body.source || BOOKING_SOURCE.RECEPTION,
    role: req.membership?.role,
  })
  // Each session of a series is paid its own deposit; one refused undoes the whole booking.
  if (req.body.deposit?.amount > 0) {
    try {
      for (const [index, session] of data.created.entries()) {
        data.created[index] = await takeDeposit(req, session.id, req.body.deposit)
      }
    } catch (error) {
      const kept = await undoBooking(req, data.created)
      if (!kept.length) throw error
      // Some sessions couldn't be undone and stand: the desk is told only about those left without a deposit.
      const created = await Promise.all(kept.map((visit) => appointmentService.getAppointment(req.clinicId, visit.id)))
      const missing = (await Promise.all(kept.map((visit) => holdsDeposit(req, visit.id)))).filter((held) => !held).length
      const message = missing ? `Booked ${kept.length} sessions; the deposit was not taken on ${missing}: ${error.message}` : `Booked ${kept.length} sessions`
      return sendSuccess(res, { status: 201, message, data: { created, skipped: data.skipped, ...(missing ? { depositRefused: true } : {}) } })
    }
  }
  const message = data.skipped.length
    ? `Booked ${data.created.length} sessions; ${data.skipped.length} could not be booked`
    : `Booked ${data.created.length} sessions`
  return sendSuccess(res, { status: 201, message, data })
}

export async function list(req, res) {
  const own = await ownDoctorId(req)
  const result = await appointmentService.listAppointments(req.clinicId, own ? { ...req.query, doctorId: ownFilter(own, req.query.doctorId) } : req.query)
  return sendSuccess(res, { message: 'Appointments retrieved', data: result.items, meta: result.meta })
}

export async function day(req, res) {
  const date = req.query.date || clinicToday(req.clinic.timezone)
  const own = await ownDoctorId(req)
  const data = await appointmentService.dayBoard(req.clinicId, { date, doctorId: ownFilter(own, req.query.doctorId), timezone: req.clinic.timezone })
  return sendSuccess(res, { message: 'Day appointments', data, meta: { date } })
}

export async function getById(req, res) {
  await assertOwnAppointment(req)
  const data = await appointmentService.getAppointment(req.clinicId, req.params.appointmentId)
  return sendSuccess(res, { message: 'Appointment details', data })
}

export async function update(req, res) {
  await assertOwnAppointment(req)
  await assertClinicianBooking(req, req.body)
  const data = await appointmentService.updateAppointment(req.clinicId, req.params.appointmentId, req.body, req.user._id, req.membership?.role)
  return sendSuccess(res, { message: 'Appointment updated successfully', data })
}

export async function pulses(req, res) {
  await assertOwnAppointment(req)
  const data = await appointmentService.recordPulses(req.clinicId, req.params.appointmentId, req.body.pulses)
  return sendSuccess(res, { message: 'Pulses recorded', data })
}

export async function changeStatus(req, res) {
  await assertOwnAppointment(req)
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
  await assertOwnAppointment(req)
  const data = await appointmentService.deleteAppointment(req.clinicId, req.params.appointmentId)
  return sendSuccess(res, { message: 'Appointment deleted', data })
}

export async function cancel(req, res) {
  await assertOwnAppointment(req)
  const { appointment, cancelled, kept = 0 } = await appointmentService.cancelAppointment(
    req.clinicId,
    req.params.appointmentId,
    req.body?.scope,
    req.membership?.role,
  )
  return sendSuccess(res, { message: 'Appointment cancelled', data: appointment, meta: { cancelled, kept } })
}

export async function remind(req, res) {
  await assertOwnAppointment(req)
  const data = await sendReminder(req.clinic, req.params.appointmentId)
  return sendSuccess(res, { message: 'Reminder sent', data })
}

export async function availability(req, res) {
  const data = await appointmentService.getAvailability(req.clinicId, req.query)
  return sendSuccess(res, { message: 'Availability retrieved', data })
}

export async function followUp(req, res) {
  await assertOwnAppointment(req)
  const data = await appointmentService.setFollowUp(req.clinicId, req.params.appointmentId, req.body)
  return sendSuccess(res, { message: 'Follow-up saved', data })
}

export async function followUps(req, res) {
  const own = await ownDoctorId(req)
  const data = await appointmentService.dueFollowUps(req.clinicId, { today: clinicToday(req.clinic.timezone), doctorId: own })
  return sendSuccess(res, { message: 'Follow-ups due', data })
}

export async function onlineRequests(req, res) {
  const own = await ownDoctorId(req)
  const data = await appointmentService.onlineRequests(req.clinicId, { today: clinicToday(req.clinic.timezone), doctorId: own })
  return sendSuccess(res, { message: 'Website bookings to confirm', data })
}

export async function confirmationSent(req, res) {
  await assertOwnAppointment(req)
  const data = await appointmentService.markConfirmationSent(req.clinicId, req.params.appointmentId)
  return sendSuccess(res, { message: 'Confirmation message noted', data })
}

export async function whatsappReminded(req, res) {
  await assertOwnAppointment(req)
  const data = await appointmentService.markWhatsappReminded(req.clinicId, req.params.appointmentId)
  return sendSuccess(res, { message: 'WhatsApp reminder noted', data })
}

export async function deposit(req, res) {
  await assertOwnAppointment(req)
  const data = await takeDeposit(req, req.params.appointmentId, req.body)
  return sendSuccess(res, { message: 'Deposit saved', data })
}

/** Brings upcoming bookings from another system into the schedule (a dry run only reports). */
export async function importAll(req, res) {
  const data = await importAppointments(req, req.body)
  if (!req.body.dryRun && data.created > 0) await audit(req, 'appointment.import')
  return sendSuccess(res, { status: req.body.dryRun ? 200 : 201, message: req.body.dryRun ? 'Import checked' : 'Appointments imported', data })
}

/** The clinician to act for: a clinician only ever for themselves. */
async function dayOffDoctor(req, asked) {
  const own = await ownDoctorId(req)
  return { doctorId: own ?? asked, own }
}

/** How many visits the clinician still has open that day, before calling it off. */
export async function dayOffPreview(req, res) {
  const { doctorId } = await dayOffDoctor(req, req.query.doctorId)
  if (!doctorId || !req.query.date) throw new ApiError(400, 'Choose the clinician and the day')
  const open = await appointmentService.openOnDay(req.clinicId, { doctorId, date: req.query.date, now: clinicNow(req.clinic.timezone) })
  return sendSuccess(res, { message: 'Open visits', data: { doctorId, date: req.query.date, open } })
}

/** The clinic's booking link, on the address the desk is using (a clinic's own domain opens its page). */
function bookingUrl(req) {
  if (!req.clinic.slug) return ''
  const origin = String(req.get('origin') || '').replace(/\/$/, '')
  if (origin && origin !== env.appUrl && env.clientOrigins.includes(origin)) return origin
  return `${env.appUrl}/book/${req.clinic.slug}`
}

/** The clinician can't come in: cancels the day's open visits and lists the patients to message. */
export async function cancelDay(req, res) {
  const { doctorId, own } = await dayOffDoctor(req, req.body.doctorId)
  const data = await appointmentService.cancelDoctorDay(req.clinicId, {
    doctorId,
    date: req.body.date,
    role: req.membership?.role,
    actorId: req.user?._id ?? req.user?.id,
    fromClinician: Boolean(own),
    today: clinicToday(req.clinic.timezone),
    now: clinicNow(req.clinic.timezone),
    bookUrl: bookingUrl(req),
  })
  if (data.cancelled > 0) await audit(req, 'appointment.cancel-day')
  return sendSuccess(res, { message: 'Day called off', data })
}

/** Visits cancelled for a clinician's day off, for the desk to message the patients. */
export async function absences(req, res) {
  const own = await ownDoctorId(req)
  const data = await appointmentService.doctorAbsences(req.clinicId, {
    date: req.query.date,
    doctorId: ownFilter(own, req.query.doctorId),
    today: clinicToday(req.clinic.timezone),
  })
  return sendSuccess(res, { message: 'Day-off cancellations', data })
}

export async function absenceMessaged(req, res) {
  await assertOwnAppointment(req)
  const data = await appointmentService.markAbsenceMessaged(req.clinicId, req.params.appointmentId)
  return sendSuccess(res, { message: 'Message noted', data })
}

/**
 * Who may take back a called-off day: the owner and admins for anyone; a clinician
 * only their own; the rest of the staff only for a clinician with no login of their
 * own, who could never take it back themselves.
 */
function mayTakeBack(req, scope, doctor) {
  if ([CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN].includes(req.membership?.role)) return true
  if (scope.doctor) return String(scope.doctor._id) === String(doctor._id)
  return !doctor.userId
}

/** The days called off from today on: a clinician sees only their own. */
export async function daysOff(req, res) {
  const own = await ownDoctorId(req)
  const days = await appointmentService.daysOff(req.clinicId, { doctorId: own, today: clinicToday(req.clinic.timezone) })
  const scope = await clinicalScope(req)
  const doctors = await Doctor.find({ clinicId: req.clinicId, _id: { $in: days.map((item) => item.doctorId) } }).select('userId')
  const byId = new Map(doctors.map((item) => [String(item._id), item]))
  const editor = memberPermissions(req).includes('appointments.edit')
  const data = days.map((item) => ({ ...item, canUndo: editor && byId.has(item.doctorId) && mayTakeBack(req, scope, byId.get(item.doctorId)) }))
  return sendSuccess(res, { message: 'Days called off', data })
}

export async function undoDayOff(req, res) {
  const doctor = mongoose.isValidObjectId(req.body.doctorId)
    ? await Doctor.findOne({ _id: req.body.doctorId, clinicId: req.clinicId }).select('userId')
    : null
  if (!doctor) throw new ApiError(404, 'Doctor not found')
  if (!mayTakeBack(req, await clinicalScope(req), doctor)) {
    throw new ApiError(403, 'Only the clinician, the owner or an admin can take back this day off')
  }
  const data = await appointmentService.undoDoctorDay(req.clinicId, {
    doctorId: req.body.doctorId,
    date: req.body.date,
    role: req.membership?.role,
    actorId: req.user._id,
    today: clinicToday(req.clinic.timezone),
  })
  if (data.restored > 0) await audit(req, 'appointment.undo-day-off')
  return sendSuccess(res, { message: 'Day off taken back', data })
}

export async function closeAbsences(req, res) {
  const data = await appointmentService.closeAbsences(req.clinicId, req.body.ids, await ownDoctorId(req))
  return sendSuccess(res, { message: 'Day-off list closed', data })
}
