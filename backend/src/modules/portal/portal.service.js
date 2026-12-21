import crypto from 'node:crypto'
import { APPOINTMENT_STATUS, INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicNow, clinicToday } from '../../utils/clinic-time.js'
import { appointmentIdFromToken, visitTokenMatches } from '../../utils/visit-token.js'
import { Appointment } from '../appointments/appointment.model.js'
import { cancelAppointment, confirmPendingVisit } from '../appointments/appointment.service.js'
import { notifyPatientChoice } from '../notifications/notification.service.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Invoice, invoiceTotals } from '../invoices/invoice.model.js'
import { Patient } from '../patients/patient.model.js'
import { paidBySource } from '../payments/payment.service.js'
import { arrivalNumbers, buildQueues } from '../queue/queue.service.js'
import { ArrivalCounter } from '../appointments/arrival-counter.model.js'
import { openUntil } from '../appointments/open-until.js'

const { PENDING, CONFIRMED, ARRIVED, IN_SESSION } = APPOINTMENT_STATUS
const hash = (token) => crypto.createHash('sha256').update(token).digest('hex')
const LINK_DAYS_AFTER_VISIT = 30

/** "Mona K." — enough for a patient to recognise themselves on a shared screen. */
function shortName(person) {
  if (!person) return ''
  const initial = (person.lastName ?? '').trim().charAt(0)
  return `${person.firstName ?? ''}${initial ? ` ${initial}.` : ''}`.trim()
}
const fullName = (person) => (person ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() : '')

// ---------------------------------------------------------------------------
// Waiting-room screen

/** Turns the screen on with a new secret link (the old one stops working). The token is only returned here. */
export async function createQueueDisplay(clinic) {
  const token = crypto.randomBytes(18).toString('base64url')
  clinic.queueDisplayHash = hash(token)
  await clinic.save()
  return { token }
}

export async function removeQueueDisplay(clinic) {
  clinic.queueDisplayHash = ''
  await clinic.save()
  return { removed: true }
}

/** What the screen shows: for each clinician, who is inside and who is next. Short names only. */
export async function queueDisplay(token) {
  const clinic = token ? await Clinic.findOne({ queueDisplayHash: hash(token) }) : null
  if (!clinic) throw new ApiError(404, 'This screen link is not valid')
  const date = clinicToday(clinic.timezone)
  const visits = await Appointment.find({ clinicId: clinic._id, date, status: { $in: [ARRIVED, IN_SESSION] } })
    .populate('patientId', 'firstName lastName fileNumber')
    .populate('doctorId', 'firstName lastName')
  const { byDoctor, positions } = buildQueues(visits, clinicNow(clinic.timezone))
  // Arrival numbers count those already seen too, so each patient keeps theirs.
  const numbers = arrivalNumbers(await Appointment.find({ clinicId: clinic._id, date, byArrival: true, arrivedAt: { $ne: null } }).select('doctorId byArrival arrivedAt arrivalNumber'))
  const label = (item) => ({ name: shortName(item.patientId), fileNumber: item.patientId?.fileNumber ?? null, turnNumber: numbers.get(String(item._id)) ?? null })
  return {
    clinic: { name: clinic.name, logo: clinic.logo },
    date,
    doctors: [...byDoctor.values()]
      .map((row) => ({
        doctorId: row.doctorId,
        name: fullName(row.doctor),
        inSession: row.inSession.map(label),
        waiting: row.waiting.map((item) => ({ ...label(item), waitMinutes: positions.get(String(item._id))?.waitMinutes ?? 0 })),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }
}

// ---------------------------------------------------------------------------
// The patient's own page about one visit

async function findVisit(token) {
  const id = appointmentIdFromToken(token)
  const appointment = id ? await Appointment.findById(id) : null
  if (!appointment || !visitTokenMatches(token, id, appointment.linkVersion ?? 0)) throw new ApiError(404, 'This link is not valid')
  const clinic = await Clinic.findById(appointment.clinicId)
  if (!clinic) throw new ApiError(404, 'This link is not valid')
  const lastDay = new Date(`${appointment.date}T00:00:00Z`).getTime() + LINK_DAYS_AFTER_VISIT * 86_400_000
  if (Date.now() > lastDay) throw new ApiError(410, 'This link has expired')
  return { appointment, clinic }
}

// Visit times are stored as clinic-local times, so compare them with the clinic's own clock.
// An arrival-order visit stays open until the clinician's day closes, not just past opening.
async function isUpcoming(appointment, clinic) {
  if (![PENDING, CONFIRMED].includes(appointment.status)) return false
  const until = await openUntil(clinic._id, [appointment])
  return until(appointment).getTime() > clinicNow(clinic.timezone).getTime()
}

/**
 * What the patient sees: the clinic, their visit, their place in the queue on
 * the day, the bill for this visit, and their contact details to fill in.
 * Never their medical record.
 */
export async function getVisit(token) {
  const { appointment, clinic } = await findVisit(token)
  await appointment.populate([
    { path: 'patientId', select: 'firstName lastName email address dateOfBirth emergencyContact' },
    { path: 'doctorId', select: 'firstName lastName' },
    { path: 'serviceId', select: 'name' },
  ])
  const patient = appointment.patientId

  let queue = null
  if (appointment.status === IN_SESSION) {
    queue = { ahead: 0, waitMinutes: 0, inSession: true }
  } else if ([PENDING, CONFIRMED, ARRIVED].includes(appointment.status)) {
    // Booked patients see their turn too, once their visit is close.
    const visits = await Appointment.find({ clinicId: clinic._id, date: appointment.date, status: { $in: [PENDING, CONFIRMED, ARRIVED, IN_SESSION] } }).select('doctorId department status startAt endAt arrivedAt startedAt byArrival arrivalNumber createdAt')
    const place = buildQueues(visits, clinicNow(clinic.timezone)).positions.get(String(appointment._id))
    if (place) queue = { ...place, inSession: false }
    else if (appointment.status === ARRIVED) queue = { ahead: 0, waitMinutes: 0, inSession: false }
  }

  // The patient's expected turn among the clinician's visits that day: by visit time, or for a
  // clinician seen in arrival order, after everyone already there, then in the order of booking.
  let dayTurn = null
  if (appointment.byArrival && appointment.arrivedAt && appointment.status === ARRIVED) {
    // At the clinic: their number by when they arrived, the one the front desk calls.
    const arrived = await Appointment.find({ clinicId: clinic._id, doctorId: appointment.doctorId?._id ?? appointment.doctorId, date: appointment.date, byArrival: true, arrivedAt: { $ne: null } }).select('doctorId byArrival arrivedAt arrivalNumber')
    const number = arrivalNumbers(arrived).get(String(appointment._id))
    // Numbers taken back are not given again, so the total counts from the last one given.
    const counter = await ArrivalCounter.findOne({ clinicId: clinic._id, doctorId: appointment.doctorId?._id ?? appointment.doctorId, date: appointment.date })
    const total = Math.max(arrived.length, counter?.last ?? 0, number ?? 0, ...arrived.map((item) => item.arrivalNumber ?? 0))
    if (number) dayTurn = { number, total, arrived: true }
  } else if (appointment.byArrival && [PENDING, CONFIRMED].includes(appointment.status)) {
    // Not here yet: after everyone who has already arrived, then in the order of booking.
    const day = await Appointment.find({
      clinicId: clinic._id,
      doctorId: appointment.doctorId?._id ?? appointment.doctorId,
      date: appointment.date,
      byArrival: true,
    }).select('arrivedAt arrivalNumber status createdAt').sort({ createdAt: 1, _id: 1 })
    const arrived = day.filter((item) => item.arrivedAt)
    // Numbers taken back are not given again, so count from the last one given.
    const counter = await ArrivalCounter.findOne({ clinicId: clinic._id, doctorId: appointment.doctorId?._id ?? appointment.doctorId, date: appointment.date })
    const given = Math.max(arrived.length, counter?.last ?? 0, ...arrived.map((item) => item.arrivalNumber ?? 0))
    const coming = day.filter((item) => !item.arrivedAt && [PENDING, CONFIRMED].includes(item.status))
    const index = coming.findIndex((item) => String(item._id) === String(appointment._id))
    if (index >= 0) dayTurn = { number: given + index + 1, total: given + coming.length }
  } else if ([PENDING, CONFIRMED, ARRIVED].includes(appointment.status)) {
    const day = await Appointment.find({
      clinicId: clinic._id,
      doctorId: appointment.doctorId?._id ?? appointment.doctorId,
      date: appointment.date,
      status: { $nin: [APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW] },
    }).select('_id').sort({ startAt: 1, createdAt: 1, _id: 1 })
    const index = day.findIndex((item) => String(item._id) === String(appointment._id))
    if (index >= 0) dayTurn = { number: index + 1, total: day.length }
  }

  // Only issued bills: a draft is still being prepared by the clinic.
  const invoices = await Invoice.find({ clinicId: clinic._id, appointmentId: appointment._id, voidedAt: null, status: { $ne: INVOICE_STATUS.DRAFT } })
  const bills = await Promise.all(invoices.map(async (invoice) => {
    // The patient sees their own share; a contract's part is settled with the clinic separately.
    const total = Math.round((invoiceTotals(invoice).total - (invoice.contractShare ?? 0)) * 100) / 100
    const paid = (await paidBySource(clinic._id, invoice._id)).patient
    return { number: invoice.number, issuedOn: invoice.issuedOn, currency: invoice.currency === 'USD' ? 'USD' : 'EGP', total, paid, remaining: Math.max(0, Math.round((total - paid) * 100) / 100) }
  }))
  const upcoming = await isUpcoming(appointment, clinic)

  return {
    clinic: { name: clinic.name, slug: clinic.slug, logo: clinic.logo, phone: clinic.phone, address: [clinic.buildingNumber, clinic.address, clinic.area, clinic.city].filter(Boolean).join('، '), mapsUrl: clinic.mapsUrl },
    visit: {
      date: appointment.date,
      startTime: appointment.startTime,
      byArrival: Boolean(appointment.byArrival),
      endTime: appointment.endTime,
      status: appointment.status,
      mode: appointment.mode,
      meetingUrl: appointment.mode === 'online' ? appointment.meetingUrl : '',
      doctorName: fullName(appointment.doctorId),
      serviceName: appointment.serviceId?.name ?? '',
      reference: appointment.bookingReference,
      canConfirm: appointment.status === PENDING && upcoming,
      canCancel: upcoming,
      // Cancelled because the clinician called off the day.
      doctorOff: appointment.status === APPOINTMENT_STATUS.CANCELLED && Boolean(appointment.absenceCancelledAt),
    },
    queue,
    dayTurn,
    bills,
    // A site booking on a file already on record: its details stay out of this page.
    detailsLocked: Boolean(appointment.detailsLocked),
    patient: appointment.detailsLocked ? {
      firstName: patient?.firstName ?? '',
      email: '',
      address: '',
      dateOfBirth: '',
      emergencyContact: { name: '', relationship: '', phone: '' },
    } : {
      firstName: patient?.firstName ?? '',
      email: patient?.email ?? '',
      address: patient?.address ?? '',
      dateOfBirth: patient?.dateOfBirth ?? '',
      emergencyContact: {
        name: patient?.emergencyContact?.name ?? '',
        relationship: patient?.emergencyContact?.relationship ?? '',
        phone: patient?.emergencyContact?.phone ?? '',
      },
    },
  }
}

export async function confirmVisit(token) {
  const { appointment, clinic } = await findVisit(token)
  if (appointment.status !== PENDING || !(await isUpcoming(appointment, clinic))) throw new ApiError(409, 'This visit cannot be confirmed')
  // Under the visit's locks and only while still pending, so it never brings back a visit just cancelled.
  await confirmPendingVisit(appointment.clinicId, appointment._id)
  await notifyPatientChoice(appointment.clinicId, appointment, 'patient-confirmed')
  return getVisit(token)
}

export async function cancelVisit(token) {
  const { appointment, clinic } = await findVisit(token)
  if (!(await isUpcoming(appointment, clinic))) throw new ApiError(409, 'This visit cannot be cancelled')
  await cancelAppointment(appointment.clinicId, appointment._id, 'one', null, { openOnly: true })
  await notifyPatientChoice(appointment.clinicId, appointment, 'patient-cancelled')
  return getVisit(token)
}

/** The patient fills in or corrects their contact details before coming in. */
export async function updateDetails(token, input) {
  const { appointment } = await findVisit(token)
  if (appointment.detailsLocked) throw new ApiError(403, 'These details can only be changed at the clinic')
  const patient = await Patient.findOne({ _id: appointment.patientId, clinicId: appointment.clinicId })
  if (!patient) throw new ApiError(404, 'This link is not valid')
  for (const key of ['email', 'address', 'dateOfBirth']) {
    if (input[key] !== undefined) patient[key] = input[key]
  }
  if (input.emergencyContact) {
    patient.emergencyContact = { ...(patient.emergencyContact?.toObject?.() ?? patient.emergencyContact ?? {}), ...input.emergencyContact }
  }
  await patient.save()
  return getVisit(token)
}
