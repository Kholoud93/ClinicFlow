import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { APPOINTMENT_MODE, APPOINTMENT_STATUS, BOOKING_SOURCE, CLINIC_ROLE, DEPARTMENT, INVOICE_STATUS, REPEAT_INTERVAL_DAYS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { buildSlots, combineDateTime, fromMinutes, isWithinWorkingHours, openHours, toMinutes } from '../../utils/hours.js'
import { addDays, clinicNow, clinicToday } from '../../utils/clinic-time.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Clinic } from '../clinics/clinic.model.js'
import { resolvePayer } from '../contracts/contract.service.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Invoice } from '../invoices/invoice.model.js'
import { MedicalRecord } from '../medical-records/medical-record.model.js'
import { consumeEnrollment, drawPulses, findActiveEnrollment, restoreEnrollment, restorePulses, retakePulses } from '../packages/package.service.js'
import { withBillingLock } from '../invoices/invoice.service.js'
import { withPulseLock } from '../payments/patient-lock.js'
import { Patient } from '../patients/patient.model.js'
import { notifyDoctorAbsent, notifyVisitStep } from '../notifications/notification.service.js'
import { notifyCancellation, notifyDayOff } from '../reminders/reminder.service.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'
import { arrivalNumbers, compareKeys, onClinicDay, queuePositions } from '../queue/queue.service.js'
import { ArrivalCounter } from './arrival-counter.model.js'
import { DoctorDayOff, assertNotDayOff, isDayOff } from './day-off.model.js'
import { withDoctorLock } from '../doctors/doctor-lock.js'
import { assertDollarServicesAllowed, isOwnerClinician } from '../doctors/owner-clinician.js'
import { withRecordLock } from '../../utils/record-lock.js'
import { isTestService } from '../../utils/service-kind.js'
import { Appointment } from './appointment.model.js'
import { stillUpcoming } from './open-until.js'

// Once the patient is in with the clinician, only clinical staff change the visit.
const LOCKED_FOR_RECEPTION = [APPOINTMENT_STATUS.IN_SESSION, APPOINTMENT_STATUS.COMPLETED]

function rejectReceptionFinish(role, previous, next) {
  if (role !== CLINIC_ROLE.RECEPTIONIST || previous === next) return
  if (next === APPOINTMENT_STATUS.COMPLETED) {
    throw new ApiError(403, 'Reception cannot end a session')
  }
  if (LOCKED_FOR_RECEPTION.includes(previous)) {
    throw new ApiError(403, 'Reception cannot change a visit once the patient is in session')
  }
}

function bookingReference() {
  return `CF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
}

/**
 * `kept`: the visit keeps its clinician, specialty and service, so they are only
 * loaded: a clinician or service stopped since then doesn't block editing the visit.
 * `samePatient`: the visit keeps its patient, so one archived since is still found:
 * an archived patient's visits stay, and stay editable.
 */
async function loadScopedEntities(clinicId, input, { checkDollars = true, kept = false, samePatient = false } = {}) {
  const [patient, doctor, specialty, service] = await Promise.all([
    Patient.findOne({ _id: input.patientId, clinicId, ...(samePatient ? {} : { deletedAt: null }) }),
    Doctor.findOne({ _id: input.doctorId, clinicId }),
    Specialty.findOne({ _id: input.specialtyId, clinicId, ...(kept ? {} : { active: true }) }),
    Service.findOne({ _id: input.serviceId, clinicId, ...(kept ? {} : { active: true }) }),
  ])

  if (!patient) throw new ApiError(400, 'Patient does not belong to this clinic')
  if (!doctor || (!kept && doctor.status !== 'active')) throw new ApiError(400, 'Doctor is not available')
  if (!specialty) throw new ApiError(400, 'Specialty does not belong to this clinic')
  if (!service) throw new ApiError(400, 'Service does not belong to this clinic')
  if (kept) return { patient, doctor, specialty, service }
  if (!doctor.hasSpecialty(specialty._id)) {
    throw new ApiError(400, 'Doctor does not belong to the selected specialty')
  }
  if (service.specialtyId.toString() !== specialty._id.toString()) {
    throw new ApiError(400, 'Service does not belong to the selected specialty')
  }
  if (!doctor.serviceIds.some((id) => id.toString() === service._id.toString())) {
    throw new ApiError(400, 'Service is not offered by this doctor')
  }
  if (checkDollars) await assertDollarServicesAllowed(clinicId, doctor, [service])

  return { patient, doctor, specialty, service }
}

/** A visit with a clinician who sees patients in arrival order is filed at the day's opening time. */
function arrivalStart(doctor, date) {
  const open = openHours(doctor.workingHours, date)
  if (!open) throw new ApiError(400, 'Selected time is outside the doctor working hours')
  return open.start
}

function computeEndTime(startTime, durationMinutes) {
  return fromMinutes(toMinutes(startTime) + durationMinutes)
}

const SLOT_TAKEN = 'Doctor already has an appointment in this time range'

async function assertNoOverlap({
  clinicId,
  doctorId,
  startAt,
  endAt,
  ignoreId,
  session,
}) {
  const filter = {
    clinicId,
    doctorId,
    status: { $ne: APPOINTMENT_STATUS.CANCELLED },
    // A test booked without a clinician is only filed under one: it was booked by the
    // clinic's hours and checked against the test's own bookings, not the clinician's time.
    filedOnly: { $ne: true },
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
  }
  if (ignoreId) {
    filter._id = { $ne: ignoreId }
  }

  const query = Appointment.findOne(filter).select('_id')
  if (session) {
    query.session(session)
  }
  const conflict = await query
  if (conflict) {
    throw new ApiError(409, SLOT_TAKEN)
  }
}

export async function getAvailability(clinicId, { doctorId, date, serviceId }) {
  const doctor = await Doctor.findOne({ _id: doctorId, clinicId, status: 'active' })
  if (!doctor) {
    throw new ApiError(404, 'Doctor not found')
  }

  let durationMinutes = 30
  if (serviceId) {
    const service = await Service.findOne({ _id: serviceId, clinicId, active: true })
    if (!service) {
      throw new ApiError(400, 'Service does not belong to this clinic')
    }
    durationMinutes = service.durationMinutes
  }
  // The clinician called off this day: nothing to book.
  if (await isDayOff(clinicId, doctor._id, date)) return []
  // A clinician who sees patients in arrival order has one entry a day: the day itself.
  if (doctor.byArrival) {
    const open = openHours(doctor.workingHours, date)
    return open ? [{ time: open.start, end: fromMinutes(toMinutes(open.start) + durationMinutes), available: true, byArrival: true, closes: open.close }] : []
  }

  const appointments = await Appointment.find({
    clinicId,
    doctorId,
    date,
    status: { $ne: APPOINTMENT_STATUS.CANCELLED },
    // Tests only filed under the clinician don't take their time (see assertNoOverlap).
    filedOnly: { $ne: true },
  }).select('startTime endTime')

  const busyRanges = appointments.map((item) => ({
    start: item.startTime,
    end: item.endTime,
  }))

  return buildSlots(doctor.workingHours, date, durationMinutes, busyRanges)
}

/** A test the clinic offers on its site (a service of the "test" kind). */
async function loadTest(clinicId, serviceId) {
  const service = mongoose.isValidObjectId(serviceId)
    ? await Service.findOne({ _id: serviceId, clinicId, active: true })
    : null
  if (!isTestService(service)) throw new ApiError(404, 'Test not found')
  return service
}

/**
 * The clinician a test on this day is filed under: one of the test's specialty, one who
 * offers it first (a test is not tied to a clinician, so the clinic need not add it to
 * anyone's services), skipping those who called the day off. null when no clinician
 * can take the test at all; false when all who could have called the day off.
 */
async function testClinician(clinicId, service, date) {
  let doctors = (await Doctor.find({ clinicId, status: 'active' }).sort({ createdAt: 1 }))
    .filter((item) => item.hasSpecialty(service.specialtyId))
  // A test priced in dollars is the owner's own, like any dollar session.
  if (service.currency === 'USD') {
    const owners = await Promise.all(doctors.map((item) => isOwnerClinician(clinicId, item)))
    doctors = doctors.filter((_, index) => owners[index])
  }
  if (!doctors.length) return null
  const off = new Set((await DoctorDayOff.find({ clinicId, date, doctorId: { $in: doctors.map((item) => item._id) } }).select('doctorId')).map((item) => String(item.doctorId)))
  const open = doctors.filter((item) => !off.has(String(item._id)))
  const offers = (item) => item.serviceIds.some((id) => id.toString() === service._id.toString())
  return open.find(offers) ?? open[0] ?? false
}

/** The times a test can be booked: the clinic's own hours, one visitor per test at a time. */
export async function getTestAvailability(clinicId, { serviceId, date }) {
  const [clinic, service] = await Promise.all([Clinic.findById(clinicId).select('workingHours'), loadTest(clinicId, serviceId)])
  // Every clinician who could take the test has called the day off.
  if ((await testClinician(clinicId, service, date)) === false) return []
  const booked = await Appointment.find({
    clinicId,
    serviceId: service._id,
    date,
    status: { $ne: APPOINTMENT_STATUS.CANCELLED },
  }).select('startTime endTime')
  const busyRanges = booked.map((item) => ({ start: item.startTime, end: item.endTime }))
  return buildSlots(clinic?.workingHours ?? [], date, service.durationMinutes, busyRanges)
}

/**
 * A test booked without picking a clinician (from the clinic's site or by its staff): the
 * test, day and time only. The visit is filed under a clinician who offers the test, and the
 * clinic can move it to whoever runs it.
 */
export async function createTestAppointment(clinicId, input, { source, createdBy = null, role = null } = {}) {
  await assertNewVisitStatus(clinicId, input, role)
  const service = await loadTest(clinicId, input.serviceId)
  const [clinic, specialty, patient] = await Promise.all([
    Clinic.findById(clinicId).select('workingHours'),
    Specialty.findOne({ _id: service.specialtyId, clinicId, active: true }),
    Patient.findOne({ _id: input.patientId, clinicId, deletedAt: null }),
  ])
  if (!patient) throw new ApiError(400, 'Patient does not belong to this clinic')

  const startTime = input.startTime
  const endTime = computeEndTime(startTime, service.durationMinutes)
  if (!isWithinWorkingHours(clinic?.workingHours ?? [], input.date, startTime, endTime)) {
    throw new ApiError(400, 'Selected time is outside the clinic working hours')
  }
  const startAt = combineDateTime(input.date, startTime)
  const endAt = combineDateTime(input.date, endTime)

  // One booking of a test at a time: the "already booked at this time" check below is
  // per test, so it must not run for two bookings at once under different clinicians.
  return withRecordLock(
    Service,
    { _id: service._id, clinicId },
    'testBookingLockUntil',
    { busy: 'This test is being booked; try again', missing: 'Test not found' },
    async () => {
      // The clinician is chosen under the lock; one who calls the day off between the
      // choice and the booking is passed over and another one chosen.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const doctor = await testClinician(clinicId, service, input.date)
        if (doctor === false) throw new ApiError(409, 'The clinicians for this test have called off this day; choose another day')
        if (!specialty || !doctor) throw new ApiError(400, 'This test cannot be booked online')
        const billing = await resolvePayer(clinicId, { patient, doctorId: doctor._id, service, date: input.date, payer: input.payer, contractId: input.contractId, approvalNumber: input.approvalNumber })
        const payload = {
          clinicId,
          patientId: patient._id,
          doctorId: doctor._id,
          specialtyId: specialty._id,
          serviceId: service._id,
          department: specialty.department,
          date: input.date,
          startTime,
          endTime,
          startAt,
          endAt,
          byArrival: false,
          status: input.status || APPOINTMENT_STATUS.PENDING,
          arrivedAt: input.status === APPOINTMENT_STATUS.ARRIVED ? new Date() : null,
          source: source || input.source || BOOKING_SOURCE.ONLINE,
          notes: input.notes || '',
          mode: service.mode || APPOINTMENT_MODE.IN_PERSON,
          visitType: 'test',
          filedOnly: true,
          meetingUrl: '',
          seriesId: null,
          ...billing,
          bookingReference: bookingReference(),
          createdBy,
        }
        const created = await withDoctorLock(clinicId, doctor._id, async () => {
          if (await isDayOff(clinicId, doctor._id, input.date)) return null
          const taken = await Appointment.exists({
            clinicId,
            serviceId: service._id,
            status: { $ne: APPOINTMENT_STATUS.CANCELLED },
            startAt: { $lt: endAt },
            endAt: { $gt: startAt },
          })
          if (taken) throw new ApiError(409, 'This test is already booked at this time')
          return finishPastVisit(clinicId, await Appointment.create(payload))
        })
        if (created) return created
      }
      throw new ApiError(409, 'The clinicians for this test have called off this day; choose another day')
    },
  )
}

// A new visit starts booked, confirmed or (a walk-in) arrived. Going in and finishing
// happen on the visit itself, where the role rules, package use and visit times apply.
const NEW_VISIT_STATUSES = [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED, APPOINTMENT_STATUS.ARRIVED]
// Only for a day that has passed, and never by reception: entering how earlier visits ended.
const PAST_VISIT_STATUSES = [APPOINTMENT_STATUS.COMPLETED, APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW]

async function assertNewVisitStatus(clinicId, input, role) {
  if (!input.status || NEW_VISIT_STATUSES.includes(input.status)) return
  if (PAST_VISIT_STATUSES.includes(input.status) && role && role !== CLINIC_ROLE.RECEPTIONIST) {
    const clinic = await Clinic.findById(clinicId).select('timezone')
    if (input.date < clinicToday(clinic?.timezone)) return
  }
  throw new ApiError(400, 'A new visit can only be booked, confirmed or marked arrived')
}

/**
 * The kind of a new visit when staff don't pick one: a patient never seen
 * before (no earlier visit that happened or is still booked) comes for a first
 * visit; anyone else for the service's usual kind, or a follow-up.
 */
async function resolveVisitType(clinicId, patientId, service, chosen) {
  if (chosen) return chosen
  const seenBefore = await Appointment.exists({
    clinicId,
    patientId,
    status: { $nin: [APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW] },
  })
  if (!seenBefore) return 'first'
  return service.visitType || 'follow-up'
}

export async function createAppointment(clinicId, input, { createdBy = null, source, seriesId = null, role = null } = {}) {
  // A test can be booked without a clinician: the clinic's hours, one visitor per test at a time.
  if (!input.doctorId) return createTestAppointment(clinicId, input, { createdBy, source, role })
  await assertNewVisitStatus(clinicId, input, role)
  const { patient, doctor, specialty, service } = await loadScopedEntities(clinicId, input)
  const billing = await resolvePayer(clinicId, { patient, doctorId: doctor._id, service, date: input.date, payer: input.payer, contractId: input.contractId, approvalNumber: input.approvalNumber })
  const byArrival = Boolean(doctor.byArrival)
  const startTime = byArrival ? arrivalStart(doctor, input.date) : input.startTime
  const endTime = computeEndTime(startTime, service.durationMinutes)

  if (!byArrival && !isWithinWorkingHours(doctor.workingHours, input.date, startTime, endTime)) {
    throw new ApiError(400, 'Selected time is outside the doctor working hours')
  }
  const visitType = await resolveVisitType(clinicId, patient._id, service, input.visitType)

  const startAt = combineDateTime(input.date, startTime)
  const endAt = combineDateTime(input.date, endTime)

  const payload = {
    clinicId,
    patientId: input.patientId,
    doctorId: doctor._id,
    specialtyId: specialty._id,
    serviceId: service._id,
    department: specialty.department,
    date: input.date,
    startTime,
    endTime,
    startAt,
    endAt,
    byArrival,
    status: input.status || APPOINTMENT_STATUS.PENDING,
    arrivedAt: input.status === APPOINTMENT_STATUS.ARRIVED ? new Date() : null,
    source: source || input.source || BOOKING_SOURCE.RECEPTION,
    notes: input.notes || '',
    mode: input.mode || service.mode || APPOINTMENT_MODE.IN_PERSON,
    visitType,
    meetingUrl: (input.mode || service.mode) === APPOINTMENT_MODE.ONLINE ? input.meetingUrl || '' : '',
    seriesId,
    ...billing,
    bookingReference: bookingReference(),
    createdBy,
  }

  // Under the clinician's booking lock, so two bookings can't both find the slot free.
  return withDoctorLock(clinicId, doctor._id, async () => {
    await assertNotDayOff(clinicId, doctor._id, payload.date)
    // Arrival-order days take any number of visits: nothing to check, so no transaction.
    if (byArrival) {
      if (payload.arrivedAt) payload.arrivalNumber = await nextArrivalNumber(clinicId, doctor._id, payload.date)
      return finishPastVisit(clinicId, await Appointment.create(payload))
    }
    const session = await mongoose.startSession()
    let appointment
    try {
      session.startTransaction()
      await assertNoOverlap({
        clinicId,
        doctorId: doctor._id,
        startAt,
        endAt,
        session,
      })
      ;[appointment] = await Appointment.create([payload], { session })
      await session.commitTransaction()
    } catch (error) {
      if (session.inTransaction()) await session.abortTransaction()
      if (!(error.message?.includes('Transaction numbers are only allowed') || error.codeName === 'IllegalOperation')) {
        throw error
      }
      await assertNoOverlap({
        clinicId,
        doctorId: doctor._id,
        startAt,
        endAt,
      })
      appointment = await Appointment.create(payload)
    } finally {
      session.endSession()
    }
    // After the booking is saved, so a package error reaches the user as itself.
    return finishPastVisit(clinicId, appointment)
  })
}

/** A past visit entered as completed uses its package session like any finished visit. */
async function finishPastVisit(clinicId, appointment) {
  if (appointment.status === APPOINTMENT_STATUS.COMPLETED) {
    await drawPackageSession(clinicId, appointment)
    await appointment.save()
  }
  return appointment.toSafeObject()
}

/** The date of the `index`th session of a series (0 is the first). */
export function repeatDate(date, repeat, index) {
  if (repeat.every !== 'custom') return addDays(date, index * REPEAT_INTERVAL_DAYS[repeat.every])
  if (repeat.unit === 'day') return addDays(date, index * repeat.interval)
  if (repeat.unit === 'week') return addDays(date, index * repeat.interval * 7)
  // Months: the same day of the month, or the month's last day when it is shorter.
  const [year, month, day] = date.split('-').map(Number)
  const target = new Date(Date.UTC(year, month - 1 + index * repeat.interval, 1))
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(day, last))
  return target.toISOString().slice(0, 10)
}

/**
 * Books the same session every week (or every two weeks, or every N days, weeks or months). Sessions whose
 * slot is already taken are skipped and reported, so reception can place
 * them by hand.
 */
export async function createSeries(clinicId, input, options = {}) {
  const { repeat, ...first } = input
  const seriesId = new mongoose.Types.ObjectId()
  const created = []
  const skipped = []
  const dates = Array.from({ length: repeat.count }, (_, index) => repeatDate(first.date, repeat, index))

  // Coverage depends on the date (a contract can end mid-series), so check
  // every date before booking any, rather than failing halfway through.
  if (first.payer === 'contract') {
    const { patient, doctor, service } = await loadScopedEntities(clinicId, first)
    for (const date of dates) {
      await resolvePayer(clinicId, { patient, doctorId: doctor._id, service, date, payer: first.payer, contractId: first.contractId, approvalNumber: first.approvalNumber })
    }
  }

  for (const date of dates) {
    try {
      created.push(await createAppointment(clinicId, { ...first, date }, { ...options, seriesId }))
    } catch (error) {
      // Bad input fails every date alike; only taken slots are skipped.
      if (!(error instanceof ApiError) || error.statusCode !== 409) throw error
      skipped.push({ date, reason: error.message })
    }
  }

  if (created.length === 0) {
    throw new ApiError(409, 'None of the sessions in this series could be booked', skipped)
  }
  return { seriesId: seriesId.toString(), created, skipped }
}

export async function listAppointments(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.doctorId) filter.doctorId = query.doctorId
  if (query.patientId) filter.patientId = query.patientId
  if (query.date) filter.date = query.date
  if (query.source) filter.source = query.source
  if (query.status) filter.status = query.status
  if (query.seriesId) filter.seriesId = query.seriesId

  const [items, total] = await Promise.all([
    Appointment.find(filter).sort({ startAt: 1 }).skip(skip).limit(limit),
    Appointment.countDocuments(filter),
  ])

  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

/**
 * One day's appointments with the names the front desk needs, for the
 * dashboard's day view. Cancelled visits are included so they can be shown.
 */
export async function dayBoard(clinicId, { date, doctorId, timezone }) {
  // With the day before's visits that run past midnight into this one, open or closed, as
  // the day's own are listed.
  const filter = { clinicId, ...onClinicDay(date) }
  if (doctorId) filter.doctorId = doctorId
  // Visit times are stored as clinic-local times, so the queue counts from the clinic's own clock.
  const queue = await queuePositions(clinicId, date, clinicNow(timezone))
  const items = await Appointment.find(filter)
    .sort({ startAt: 1 })
    .populate('patientId', 'firstName lastName phone fileNumber')
    .populate('doctorId', 'firstName lastName')
    .populate('serviceId', 'name')
  const name = (person) => (person ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() : '')
  // An arrival-order clinician's visits stay together at their earliest opening
  // time (hours may have changed since some were booked): those who came first,
  // by their number, then those not here yet, in the order they booked.
  const numbers = arrivalNumbers(items)
  // Shown only while the patient is, or was, seen: not on a visit cancelled after arriving.
  const SEEN = [APPOINTMENT_STATUS.ARRIVED, APPOINTMENT_STATUS.IN_SESSION, APPOINTMENT_STATUS.COMPLETED]
  const numberOf = (item) => (SEEN.includes(item.status) ? numbers.get(item._id.toString()) ?? null : null)
  const doctorKey = (item) => (item.doctorId?._id ?? item.doctorId).toString()
  const opening = new Map()
  for (const item of items) {
    if (item.byArrival && !(opening.get(doctorKey(item)) <= item.startAt)) opening.set(doctorKey(item), item.startAt)
  }
  const keyOf = (item) => (item.byArrival
    ? [opening.get(doctorKey(item)).getTime(), 0, doctorKey(item), numberOf(item) ?? Infinity, item.createdAt.getTime()]
    : [item.startAt.getTime(), 1, '', 0, item.createdAt.getTime()])
  items.sort((a, b) => compareKeys(keyOf(a), keyOf(b)))
  return items.map((item) => ({
    ...item.toSafeObject(),
    patientId: item.patientId?._id?.toString() ?? String(item.patientId),
    doctorId: item.doctorId?._id?.toString() ?? String(item.doctorId),
    serviceId: item.serviceId?._id?.toString() ?? String(item.serviceId),
    patientName: name(item.patientId),
    patientPhone: item.patientId?.phone ?? '',
    patientFileNumber: item.patientId?.fileNumber ?? null,
    doctorName: name(item.doctorId),
    serviceName: item.serviceId?.name ?? '',
    queue: queue.get(item._id.toString()) ?? null,
    arrivalNumber: numberOf(item),
  }))
}

/**
 * Visits booked on the clinic's website that the desk hasn't confirmed yet, from today on:
 * each needs a confirmation message (or call) before it counts as a set time.
 */
export async function onlineRequests(clinicId, { today, doctorId = null }) {
  const items = await Appointment.find({
    clinicId,
    source: BOOKING_SOURCE.ONLINE,
    status: APPOINTMENT_STATUS.PENDING,
    date: { $gte: today },
    ...(doctorId ? { doctorId } : {}),
  })
    .sort({ startAt: 1 })
    .limit(200)
    .populate('patientId', 'firstName lastName phone fileNumber')
    .populate('doctorId', 'firstName lastName')
    .populate('serviceId', 'name')
  const name = (person) => (person ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() : '')
  return items.map((item) => ({
    ...item.toSafeObject(),
    patientId: item.patientId?._id?.toString() ?? String(item.patientId),
    doctorId: item.doctorId?._id?.toString() ?? String(item.doctorId),
    serviceId: item.serviceId?._id?.toString() ?? String(item.serviceId),
    patientName: name(item.patientId),
    patientPhone: item.patientId?.phone ?? '',
    patientFileNumber: item.patientId?.fileNumber ?? null,
    doctorName: name(item.doctorId),
    serviceName: item.serviceId?.name ?? '',
    queue: null,
    arrivalNumber: null,
  }))
}

/** Notes that the desk sent a website booking its confirmation message. */
export async function markConfirmationSent(clinicId, appointmentId) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  if (![APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED].includes(appointment.status)) {
    throw new ApiError(409, 'Only upcoming appointments can be confirmed')
  }
  appointment.confirmationSentAt = new Date()
  await appointment.save()
  return appointment.toSafeObject()
}

/** Notes that the front desk sent a WhatsApp reminder for an upcoming visit. */
export async function markWhatsappReminded(clinicId, appointmentId) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  if (![APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED].includes(appointment.status)) {
    throw new ApiError(409, 'Only upcoming appointments can be reminded')
  }
  appointment.whatsappRemindedAt = new Date()
  await appointment.save()
  return appointment.toSafeObject()
}

const NOT_ATTENDING = [APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW]

const personName = (person) => (person ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() : '')

/**
 * The visits cancelled because their clinician called off the day, from today on
 * (or on one day), with what the desk needs to message each patient.
 */
// The desk's list of patients to message clears itself this long after the day was called off.
const DAY_OFF_LIST_HOURS = 48

export async function doctorAbsences(clinicId, { date, doctorId, today, now = new Date() }) {
  const filter = {
    clinicId,
    absenceCancelledAt: { $gte: new Date(now.getTime() - DAY_OFF_LIST_HOURS * 3_600_000) },
    absenceClosedAt: null,
    status: APPOINTMENT_STATUS.CANCELLED,
  }
  filter.date = date ? date : { $gte: today }
  if (doctorId) filter.doctorId = doctorId
  const items = await Appointment.find(filter)
    .sort({ date: 1, startAt: 1 })
    .populate('patientId', 'firstName lastName phone')
    .populate('doctorId', 'firstName lastName')
  return items.map((item) => ({
    id: item._id.toString(),
    date: item.date,
    startTime: item.startTime,
    doctorId: item.doctorId?._id?.toString() ?? String(item.doctorId),
    doctorName: personName(item.doctorId),
    patientName: personName(item.patientId),
    patientPhone: item.patientId?.phone ?? '',
    messagedAt: item.absenceMessagedAt ?? null,
  }))
}

/** A clinician's visits on a day that are still open and still to come: the ones calling the day off cancels. */
async function upcomingOnDay(clinicId, { doctorId, date, now }) {
  const open = await Appointment.find({ clinicId, doctorId, date, status: { $in: OPEN_STATUSES } }).select('_id status byArrival doctorId date startAt endAt').sort({ startAt: 1 })
  return stillUpcoming(clinicId, open, now)
}

/** How many visits a clinician still has to come on a day (before calling it off). */
export async function openOnDay(clinicId, { doctorId, date, now }) {
  return (await upcomingOnDay(clinicId, { doctorId, date, now })).length
}

/**
 * The clinician can't come in on a day: cancels every visit still open that day
 * (each under its own locks, patients emailed as for any cancellation) and marks
 * them so the desk can message each patient to book again.
 */
export async function cancelDoctorDay(clinicId, { doctorId, date, role, actorId, fromClinician, today, now, bookUrl }) {
  const doctor = await Doctor.exists({ _id: doctorId, clinicId })
  if (!doctor) throw new ApiError(404, 'Doctor not found')
  if (date < today) throw new ApiError(400, 'A day that has passed cannot be called off')
  // The day is closed to new bookings first, under the clinician's booking lock: a booking
  // either finished before (and is cancelled below) or sees the day off and is refused.
  await withDoctorLock(clinicId, doctorId, () => DoctorDayOff.updateOne(
    { clinicId, doctorId, date },
    { $setOnInsert: { clinicId, doctorId, date, createdAt: new Date() } },
    { upsert: true },
  ))
  // Visits whose time has already gone are left for the desk to close; their patients
  // aren't asked to rebook them.
  const open = await upcomingOnDay(clinicId, { doctorId, date, now })
  const done = []
  for (const { _id, status } of open) {
    // The day was taken back meanwhile: cancel no more of it.
    if (!(await isDayOff(clinicId, doctorId, date))) break
    try {
      // Quiet: these patients get the day-off email below, not the plain cancellation.
      await cancelAppointment(clinicId, _id, 'one', role, { openOnly: true, quiet: true })
      await Appointment.updateOne(
        { _id, clinicId, status: APPOINTMENT_STATUS.CANCELLED },
        { $set: { absenceCancelledAt: new Date(), absencePrevStatus: status, absenceMessagedAt: null, absenceClosedAt: null, absenceTakenBackAt: null } },
      )
      done.push(_id)
    } catch (error) {
      // A visit that started meanwhile, or is busy, stays as it is.
      if (!(error instanceof ApiError)) throw error
    }
  }
  // Taken back while its visits were being cancelled: the take-back may have missed the
  // last ones, so bring them back here too.
  if (done.length && !(await isDayOff(clinicId, doctorId, date))) {
    await restoreDayOffVisits(clinicId, { doctorId, date, role, actorId })
    return { cancelled: 0, left: open.length, takenBack: true, items: await doctorAbsences(clinicId, { date, doctorId, today }) }
  }
  const cancelled = done.length
  if (cancelled) notifyDayOff(clinicId, await Appointment.find({ _id: { $in: done }, clinicId }).sort({ startAt: 1 }), bookUrl)
  if (cancelled && fromClinician) notifyDoctorAbsent(clinicId, { doctorId, date, count: cancelled, actorId })
  return { cancelled, left: open.length - cancelled, items: await doctorAbsences(clinicId, { date, doctorId, today }) }
}

/** The days a clinician called off, from today on, with how many visits each cancelled. */
export async function daysOff(clinicId, { doctorId, today }) {
  const match = { clinicId: new mongoose.Types.ObjectId(String(clinicId)), absenceCancelledAt: { $ne: null }, absenceTakenBackAt: null, status: APPOINTMENT_STATUS.CANCELLED, date: { $gte: today } }
  if (doctorId) match.doctorId = new mongoose.Types.ObjectId(String(doctorId))
  const groups = await Appointment.aggregate([
    { $match: match },
    { $group: { _id: { doctorId: '$doctorId', date: '$date' }, count: { $sum: 1 } } },
    { $sort: { '_id.date': 1 } },
  ])
  // A day stays called off even if none of its visits could be cancelled, so list those too.
  const records = await DoctorDayOff.find({ clinicId, date: { $gte: today }, ...(doctorId ? { doctorId } : {}) }).select('doctorId date')
  const days = new Map(groups.map((item) => [`${item._id.doctorId}:${item._id.date}`, { doctorId: String(item._id.doctorId), date: item._id.date, count: item.count }]))
  for (const record of records) {
    const key = `${record.doctorId}:${record.date}`
    if (!days.has(key)) days.set(key, { doctorId: String(record.doctorId), date: record.date, count: 0 })
  }
  const list = [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
  const doctors = await Doctor.find({ clinicId, _id: { $in: list.map((item) => item.doctorId) } }).select('firstName lastName')
  const names = new Map(doctors.map((item) => [String(item._id), personName(item)]))
  return list.map((item) => ({ ...item, doctorName: names.get(item.doctorId) ?? '' }))
}

/**
 * The clinician can come in after all: brings back the visits the day-off
 * cancelled, each to the status it had, unless its time was booked meanwhile.
 */
export async function undoDoctorDay(clinicId, { doctorId, date, role, actorId, today }) {
  // A day that has passed stays as it was: its visits never took place.
  if (date < today) throw new ApiError(400, 'A day that has passed cannot be taken back')
  // Under the booking lock, as calling the day off is; a call-off still running stops at
  // its next visit and brings back the ones it cancelled.
  await withDoctorLock(clinicId, doctorId, () => DoctorDayOff.deleteOne({ clinicId, doctorId, date }))
  const { restored, kept, retry } = await restoreDayOffVisits(clinicId, { doctorId, date, role, actorId })
  if (restored) notifyDoctorAbsent(clinicId, { doctorId, date, count: restored, actorId, back: true })
  return { restored, kept, retry }
}

/**
 * Brings back a day's visits cancelled for the day off, each to the status it had.
 * Each visit is claimed first, so a take-back and a call-off finishing at the same
 * moment never both bring back (and count, and announce) the same visit. A visit whose
 * time was booked meanwhile stays cancelled, marked taken back: the desk still messages
 * its patient, and the day no longer shows as called off.
 */
async function restoreDayOffVisits(clinicId, { doctorId, date, role, actorId }) {
  const unclaimed = { clinicId, doctorId, date, absenceCancelledAt: { $ne: null }, absenceTakenBackAt: null, status: APPOINTMENT_STATUS.CANCELLED }
  const visits = await Appointment.find(unclaimed).select('_id absencePrevStatus').sort({ startAt: 1 })
  let restored = 0
  let kept = 0
  let retry = 0
  for (const visit of visits) {
    const claimed = await Appointment.updateOne({ ...unclaimed, _id: visit._id }, { $set: { absenceTakenBackAt: new Date() } })
    if (!claimed.modifiedCount) continue
    const back = OPEN_STATUSES.includes(visit.absencePrevStatus) ? visit.absencePrevStatus : APPOINTMENT_STATUS.CONFIRMED
    try {
      await changeAppointmentStatus(clinicId, visit._id, back, actorId, role)
    } catch (error) {
      if (error instanceof ApiError && error.message === SLOT_TAKEN) {
        // Its time was taken by another booking: it stays cancelled.
        kept += 1
        continue
      }
      // Anything else (the visit busy for a moment, the day called off again): let it go
      // unclaimed, so the day still shows as called off and can be taken back again.
      await Appointment.updateOne({ _id: visit._id, clinicId }, { $set: { absenceTakenBackAt: null } })
      if (!(error instanceof ApiError)) throw error
      retry += 1
      continue
    }
    restored += 1
    await Appointment.updateOne(
      { _id: visit._id, clinicId },
      { $set: { absenceCancelledAt: null, absenceMessagedAt: null, absenceClosedAt: null, absencePrevStatus: '', absenceTakenBackAt: null } },
    )
  }
  return { restored, kept, retry }
}

/** The desk closes the day-off list: its patients are no longer shown there. */
export async function closeAbsences(clinicId, ids, doctorId = null) {
  const result = await Appointment.updateMany(
    { clinicId, _id: { $in: ids }, absenceCancelledAt: { $ne: null }, ...(doctorId ? { doctorId } : {}) },
    { $set: { absenceClosedAt: new Date() } },
  )
  return { closed: result.modifiedCount }
}

/** Notes that the desk messaged a patient whose visit was cancelled for their clinician's day off. */
export async function markAbsenceMessaged(clinicId, appointmentId) {
  const updated = await Appointment.findOneAndUpdate(
    { _id: appointmentId, clinicId, absenceCancelledAt: { $ne: null } },
    { $set: { absenceMessagedAt: new Date() } },
    { new: true },
  )
  if (!updated) throw new ApiError(404, 'Appointment not found')
  return { id: updated._id.toString(), messagedAt: updated.absenceMessagedAt }
}

/**
 * Sets when the patient should come back after a visit, or notes that the desk
 * messaged them about it, or closes it. A new date reopens a closed follow-up.
 */
export async function setFollowUp(clinicId, appointmentId, { followUpOn, contacted, closed }) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  if (NOT_ATTENDING.includes(appointment.status)) {
    throw new ApiError(409, 'A follow-up needs a visit the patient attended or is booked for')
  }
  if (followUpOn !== undefined) {
    if (followUpOn && followUpOn <= appointment.date) {
      throw new ApiError(400, 'The follow-up must be after the visit')
    }
    appointment.followUpOn = followUpOn
    appointment.followUpContactedAt = null
    appointment.followUpClosedAt = null
  }
  if (contacted) appointment.followUpContactedAt = new Date()
  if (closed !== undefined) appointment.followUpClosedAt = closed ? new Date() : null
  await appointment.save()
  return appointment.toSafeObject()
}

/**
 * Patients due back within the next `ahead` days or already late, who have not
 * booked anything after the visit that asked for the follow-up.
 */
export async function dueFollowUps(clinicId, { today, ahead = 7, doctorId = null }) {
  const until = addDays(today, ahead)
  const visits = await Appointment.find({
    clinicId,
    ...(doctorId ? { doctorId } : {}),
    followUpOn: { $gt: '', $lte: until },
    followUpClosedAt: null,
    status: { $nin: NOT_ATTENDING },
  })
    .sort({ followUpOn: 1 })
    .limit(300)
    .populate('patientId', 'firstName lastName phone fileNumber')
    .populate('doctorId', 'firstName lastName')
    .populate('serviceId', 'name')
  if (!visits.length) return []

  const patientIds = [...new Set(visits.map((item) => String(item.patientId?._id ?? item.patientId)))]
  const later = await Appointment.aggregate([
    { $match: { clinicId: new mongoose.Types.ObjectId(String(clinicId)), patientId: { $in: patientIds.map((id) => new mongoose.Types.ObjectId(id)) }, status: { $nin: NOT_ATTENDING } } },
    { $group: { _id: '$patientId', lastStart: { $max: '$startAt' } } },
  ])
  const lastStart = new Map(later.map((row) => [String(row._id), row.lastStart]))
  const name = (person) => (person ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() : '')

  // A patient with two open follow-ups shows once, for the most recent visit.
  const seen = new Set()
  return visits
    .filter((item) => {
      const patientId = String(item.patientId?._id ?? item.patientId)
      return lastStart.get(patientId)?.getTime() <= item.startAt.getTime()
    })
    .sort((a, b) => b.startAt - a.startAt)
    .filter((item) => {
      const patientId = String(item.patientId?._id ?? item.patientId)
      if (seen.has(patientId)) return false
      seen.add(patientId)
      return true
    })
    .sort((a, b) => a.followUpOn.localeCompare(b.followUpOn))
    .map((item) => ({
      appointmentId: item._id.toString(),
      patientId: String(item.patientId?._id ?? item.patientId),
      patientName: name(item.patientId),
      patientPhone: item.patientId?.phone ?? '',
      patientFileNumber: item.patientId?.fileNumber ?? null,
      doctorId: String(item.doctorId?._id ?? item.doctorId),
      doctorName: name(item.doctorId),
      serviceName: item.serviceId?.name ?? '',
      visitDate: item.date,
      followUpOn: item.followUpOn,
      contactedAt: item.followUpContactedAt,
    }))
}

export async function getAppointment(clinicId, appointmentId) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  return appointment.toSafeObject()
}

async function updateAppointmentNow(clinicId, appointmentId, input, actorId = null, role = null) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  // Once the patient is in, reception can't move, re-price or reassign the visit either.
  if (role === CLINIC_ROLE.RECEPTIONIST && LOCKED_FOR_RECEPTION.includes(appointment.status)) {
    throw new ApiError(403, 'Reception cannot change a visit once the patient is in session')
  }

  const next = {
    patientId: input.patientId || appointment.patientId.toString(),
    doctorId: input.doctorId || appointment.doctorId.toString(),
    specialtyId: input.specialtyId || appointment.specialtyId.toString(),
    serviceId: input.serviceId || appointment.serviceId.toString(),
    date: input.date || appointment.date,
    startTime: input.startTime || appointment.startTime,
    notes: input.notes !== undefined ? input.notes : appointment.notes,
    status: input.status || appointment.status,
    mode: input.mode || appointment.mode,
    visitType: input.visitType || appointment.visitType || '',
    meetingUrl: input.meetingUrl !== undefined ? input.meetingUrl : appointment.meetingUrl,
    payer: input.payer ?? appointment.payer ?? 'cash',
    contractId: input.contractId !== undefined ? input.contractId : appointment.contractId?.toString(),
    approvalNumber: input.approvalNumber !== undefined ? input.approvalNumber : appointment.approvalNumber,
  }

  // Past dollar visits stay editable; the owner-only rule applies when the clinician or service changes.
  // A deposit is in pounds: a visit holding one can't move to a service priced in dollars.
  if (appointment.deposit?.amount > 0 && next.serviceId !== appointment.serviceId.toString()
    && (await Service.findOne({ _id: next.serviceId, clinicId }).select('currency'))?.currency === 'USD') {
    throw new ApiError(409, 'This visit has a deposit in pounds; remove it before moving to a service priced in dollars')
  }
  const rebooked = next.doctorId !== appointment.doctorId.toString() || next.serviceId !== appointment.serviceId.toString()
  const kept = !rebooked && next.specialtyId === appointment.specialtyId.toString()
  const samePatient = next.patientId === appointment.patientId.toString()
  const { patient, doctor, specialty, service } = await loadScopedEntities(clinicId, next, { checkDollars: rebooked, kept, samePatient })
  assertDepositStillUsable(appointment, next.status, service)
  // Only a change to who, what or when is checked against today's hours and bookings.
  const rescheduled = !kept || next.date !== appointment.date || next.startTime !== appointment.startTime
  // Coverage is checked again only when something it depends on changes, so a
  // contract stopped later doesn't block updating its past visits.
  const same = (a, b) => String(a ?? '') === String(b ?? '')
  const current = { ...appointment.toObject(), payer: appointment.payer ?? 'cash' }
  const touched = ['patientId', 'doctorId', 'serviceId', 'date', 'payer', 'contractId'].some((key) => input[key] !== undefined && !same(input[key], current[key]))
  const billing = touched
    ? await resolvePayer(clinicId, { patient, doctorId: doctor._id, service, date: next.date, payer: next.payer, contractId: next.contractId, approvalNumber: next.approvalNumber })
    : { payer: current.payer, contractId: appointment.contractId ?? null, approvalNumber: current.payer === 'contract' ? next.approvalNumber ?? '' : '' }
  if (billing.payer === 'contract' && appointment.patientPackageId) {
    // The visit already used a package session, and a package visit is never invoiced.
    throw new ApiError(409, 'This visit used a session from the patient package; it cannot be moved to a contract')
  }
  const billed = await Invoice.findOne({ clinicId, appointmentId: appointment._id, status: { $ne: INVOICE_STATUS.VOID } }).select('_id contractId')
  if (billed && String(billed.contractId ?? '') !== String(billing.contractId ?? '')) {
    throw new ApiError(409, 'This visit is already billed; cancel its invoice before changing who pays')
  }
  if (billed && (next.patientId !== appointment.patientId.toString() || next.serviceId !== appointment.serviceId.toString())) {
    throw new ApiError(409, 'This visit is already billed; cancel its invoice before changing the patient or the service')
  }
  // A package session, a deposit or a session note already belong to this patient.
  if (next.patientId !== appointment.patientId.toString()) {
    if (appointment.patientPackageId) throw new ApiError(409, 'This visit used a session from the patient package; it cannot move to another patient')
    if (appointment.deposit?.amount) throw new ApiError(409, 'This visit has a deposit; it cannot move to another patient')
    if (await MedicalRecord.exists({ clinicId, appointmentId: appointment._id })) throw new ApiError(409, 'This visit has a session note; it cannot move to another patient')
  }
  // Recorded pulses came out of this patient's packages for this service.
  const pulsesSettled = appointment.pulses != null
    && (next.patientId !== appointment.patientId.toString() || next.serviceId !== appointment.serviceId.toString() || billing.payer !== current.payer)
  if (pulsesSettled) {
    throw new ApiError(409, 'Pulses are recorded for this visit; clear them before changing the patient, the service or who pays')
  }
  const byArrival = rescheduled ? Boolean(doctor.byArrival) : Boolean(appointment.byArrival)
  if (rescheduled && byArrival) next.startTime = arrivalStart(doctor, next.date)
  const endTime = rescheduled ? computeEndTime(next.startTime, service.durationMinutes) : appointment.endTime
  if (rescheduled && !byArrival && !isWithinWorkingHours(doctor.workingHours, next.date, next.startTime, endTime)) {
    throw new ApiError(400, 'Selected time is outside the doctor working hours')
  }

  const startAt = combineDateTime(next.date, next.startTime)
  const endAt = combineDateTime(next.date, endTime)
  // Marked a no-show here, or a no-show moved: only once its (new) time has come.
  if (next.status !== appointment.status || startAt.getTime() !== appointment.startAt?.getTime()) {
    await assertNoShowDue(clinicId, next.status, startAt)
  }
  // Under the clinician's booking lock, so the slot can't be taken between the check and the save.
  // Bringing a cancelled visit back retakes its day and slot, as a status change does.
  const retaken = rescheduled || retakesSlot(appointment.status, next.status)
  return withDoctorLock(clinicId, doctor._id, async () => {
    if (retaken) await assertNotDayOff(clinicId, doctor._id, next.date)
    if (retaken && !byArrival) {
      await assertNoOverlap({
        clinicId,
        doctorId: doctor._id,
        startAt,
        endAt,
        ignoreId: appointment._id,
      })
    }
    const movedDay = appointment.doctorId.toString() !== doctor._id.toString() || appointment.date !== next.date
    appointment.byArrival = byArrival

    if (next.patientId !== appointment.patientId.toString()) appointment.linkVersion = (appointment.linkVersion ?? 0) + 1
    appointment.patientId = next.patientId
    // Moved to the clinician who runs it: from now on it takes their time.
    if (appointment.doctorId.toString() !== doctor._id.toString()) appointment.filedOnly = false
    appointment.doctorId = doctor._id
    appointment.specialtyId = specialty._id
    appointment.serviceId = service._id
    appointment.department = specialty.department
    const previousDate = appointment.date
    appointment.date = next.date
    appointment.startTime = next.startTime
    appointment.endTime = endTime
    if (appointment.startAt?.getTime() !== startAt.getTime()) {
      // The time moved, so the patient should be reminded again.
      appointment.reminderSentAt = null
    }
    appointment.startAt = startAt
    appointment.endAt = endAt
    appointment.notes = next.notes
    appointment.mode = next.mode
    appointment.visitType = next.visitType
    appointment.meetingUrl = next.mode === APPOINTMENT_MODE.ONLINE ? next.meetingUrl : ''
    Object.assign(appointment, billing)
    const newlyCancelled = isNewlyCancelled(appointment.status, next.status)
    rejectReceptionFinish(role, appointment.status, next.status)
    if (isRestored(appointment.status, next.status)) appointment.reminderSentAt = null
    const statusChanged = appointment.status !== next.status
    await syncPackageForStatus(clinicId, appointment, next.status)
    stampVisit(appointment, next.status)
    appointment.status = next.status
    await settleArrivalNumber(clinicId, appointment, { moved: movedDay })
    await appointment.save()
    if (previousDate !== appointment.date) await redateInvoiceLines(clinicId, appointment._id, previousDate, appointment.date)
    await returnHeldPulses(clinicId, appointment)
    if (newlyCancelled) notifyCancellation(clinicId, [appointment])
    if (statusChanged) await notifyVisitStep(clinicId, appointment, next.status, actorId)
    return appointment.toSafeObject()
  })
}

/** A visit billed ahead and then moved: its bill's lines name the new day. */
async function redateInvoiceLines(clinicId, appointmentId, from, to) {
  const invoices = await Invoice.find({ clinicId, appointmentId, status: { $ne: INVOICE_STATUS.VOID } })
  for (const invoice of invoices) {
    let changed = false
    for (const item of invoice.items) {
      if (item.description?.endsWith(` · ${from}`)) {
        item.description = `${item.description.slice(0, -from.length)}${to}`
        changed = true
      }
    }
    if (changed) await invoice.save()
  }
}

async function drawPackageSession(clinicId, appointment) {
  // A visit a contract pays for doesn't use up the patient's own package.
  if (appointment.payer === 'contract') return
  // A pulse-charged visit takes pulses (recordPulses), never a whole session.
  const service = await Service.findOne({ _id: appointment.serviceId, clinicId }).select('pricePerPulse')
  if (service?.pricePerPulse > 0) return
  const note = await MedicalRecord.findOne({ clinicId, appointmentId: appointment._id })
  if (appointment.patientPackageId || note?.patientPackageId) {
    appointment.patientPackageId = appointment.patientPackageId || note.patientPackageId
    if (note && !note.patientPackageId) {
      note.patientPackageId = appointment.patientPackageId
      await note.save()
    }
    return
  }
  // A session the desk already billed is paid for by that bill, not by the package as well.
  if (await Invoice.exists({ clinicId, appointmentId: appointment._id, status: { $ne: INVOICE_STATUS.VOID } })) return
  const enrollment = await findActiveEnrollment(clinicId, appointment.patientId.toString(), appointment)
  if (!enrollment) return
  await consumeEnrollment(clinicId, enrollment._id.toString(), appointment.patientId.toString())
  appointment.patientPackageId = enrollment._id
  if (note) {
    note.patientPackageId = enrollment._id
    await note.save()
  }
}

async function billedWithPulses(clinicId, appointment) {
  return appointment.pulses != null && Boolean(await Invoice.exists({ clinicId, appointmentId: appointment._id, status: { $ne: INVOICE_STATUS.VOID } }))
}

/** Gives back the pulses of a visit that was just saved as cancelled or no-show. */
async function returnHeldPulses(clinicId, appointment) {
  const held = appointment.$locals.heldPulses
  if (!held?.length) return
  appointment.$locals.heldPulses = null
  await restorePulses(clinicId, held)
}

async function syncPackageForStatus(clinicId, appointment, nextStatus) {
  const previous = appointment.status
  if (previous === nextStatus) return
  // A visit that didn't happen gives its pulses back to the patient's packages,
  // once it is saved (see returnHeldPulses). A billed one keeps them.
  if ([APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW].includes(nextStatus) && appointment.pulses != null) {
    if (await billedWithPulses(clinicId, appointment)) {
      throw new ApiError(409, 'This visit is billed for its pulses; cancel its invoice first')
    }
    appointment.$locals.heldPulses = appointment.pulseDraws.map((draw) => ({ enrollmentId: draw.enrollmentId, pulses: draw.pulses }))
    appointment.pulseDraws = []
    appointment.pulses = null
  }
  if (previous === APPOINTMENT_STATUS.COMPLETED && nextStatus !== APPOINTMENT_STATUS.COMPLETED && appointment.patientPackageId) {
    const note = await MedicalRecord.findOne({ clinicId, appointmentId: appointment._id })
    if (!note) {
      await restoreEnrollment(clinicId, appointment.patientPackageId.toString())
      appointment.patientPackageId = null
    }
  }
  if (nextStatus === APPOINTMENT_STATUS.COMPLETED && previous !== APPOINTMENT_STATUS.COMPLETED) {
    await drawPackageSession(clinicId, appointment)
  }
}

const OPEN_STATUSES = [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED]

/**
 * The next arrival number on a clinician's day. A counter keeps the last one
 * given, so a number taken back is never given again; it starts past every
 * number already held and everyone already there (visits that arrived before
 * numbers were kept). Called under the clinician's booking lock.
 */
async function nextArrivalNumber(clinicId, doctorId, date, ignoreId = null) {
  const filter = { clinicId, doctorId, date, byArrival: true, arrivedAt: { $ne: null } }
  if (ignoreId) filter._id = { $ne: ignoreId }
  const [top, count] = await Promise.all([
    Appointment.findOne({ ...filter, arrivalNumber: { $type: 'number' } }).sort({ arrivalNumber: -1 }).select('arrivalNumber'),
    Appointment.countDocuments(filter),
  ])
  const key = { clinicId, doctorId, date }
  await ArrivalCounter.updateOne(key, { $max: { last: Math.max(top?.arrivalNumber ?? 0, count) } }, { upsert: true })
  const counter = await ArrivalCounter.findOneAndUpdate(key, { $inc: { last: 1 } }, { new: true })
  return counter.last
}

/** Whether saving this visit would give it a new arrival number (so it needs the clinician's lock). */
function needsArrivalNumber(appointment, status) {
  return Boolean(appointment.byArrival) && !appointment.arrivalNumber && [APPOINTMENT_STATUS.ARRIVED, APPOINTMENT_STATUS.IN_SESSION].includes(status)
}

/**
 * Keeps a visit's arrival number in step with its arrival: given on first
 * arrival, kept while it stays, taken back when the arrival is undone, and a
 * new one at the end of the line when the visit moves to another clinician or day.
 */
async function settleArrivalNumber(clinicId, appointment, { moved = false } = {}) {
  if (!appointment.byArrival || !appointment.arrivedAt) {
    appointment.arrivalNumber = null
  } else if (moved || appointment.isModified('byArrival') || (!appointment.arrivalNumber && appointment.isModified('arrivedAt'))) {
    // Arriving now, or joining another line (another clinician or day, or now
    // seen in arrival order): the next number there.
    appointment.arrivalNumber = await nextArrivalNumber(clinicId, appointment.doctorId, appointment.date, appointment._id)
  } else if (!appointment.arrivalNumber) {
    // Arrived before numbers were kept: keep the number already shown for them.
    const day = await Appointment.find({ clinicId, doctorId: appointment.doctorId, date: appointment.date, byArrival: true, arrivedAt: { $ne: null } }).select('doctorId byArrival arrivedAt arrivalNumber')
    appointment.arrivalNumber = arrivalNumbers(day).get(String(appointment._id)) ?? null
  }
}

/**
 * Records when the patient arrived, went in and came out. Moving back to an
 * earlier step clears the later times, so the front desk sees the visit as it is.
 */
function stampVisit(appointment, status, now = new Date()) {
  const previous = appointment.status
  if (previous === status) return
  if (status === APPOINTMENT_STATUS.ARRIVED) {
    appointment.arrivedAt = appointment.arrivedAt || now
    appointment.startedAt = null
    appointment.finishedAt = null
  } else if (status === APPOINTMENT_STATUS.IN_SESSION) {
    appointment.arrivedAt = appointment.arrivedAt || now
    appointment.startedAt = now
    appointment.finishedAt = null
  } else if (status === APPOINTMENT_STATUS.COMPLETED) {
    appointment.finishedAt = now
  } else if (OPEN_STATUSES.includes(status)) {
    appointment.arrivedAt = null
    appointment.startedAt = null
    appointment.finishedAt = null
  }
}

/** An open (pending or confirmed) appointment being cancelled now: the patient is told. */
function isNewlyCancelled(previous, next) {
  return next === APPOINTMENT_STATUS.CANCELLED && OPEN_STATUSES.includes(previous)
}

/**
 * A cancelled appointment being brought back. The patient was told it was
 * cancelled, so they are reminded again as if it were newly booked.
 */
function isRestored(previous, next) {
  return previous === APPOINTMENT_STATUS.CANCELLED && OPEN_STATUSES.includes(next)
}

/**
 * A cancelled visit taking place again in any way (booked again, or set straight to
 * arrived, in session or done): it retakes its day and slot, so both are checked.
 */
function retakesSlot(previous, next) {
  return previous === APPOINTMENT_STATUS.CANCELLED && ![APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW].includes(next)
}

/**
 * A no-show that kept a deposit (in pounds) brought back to be seen and billed: refused once
 * its service is priced in dollars, as a dollar invoice can't take a pound deposit.
 */
function assertDepositStillUsable(appointment, nextStatus, service) {
  if (appointment.status !== APPOINTMENT_STATUS.NO_SHOW || nextStatus === APPOINTMENT_STATUS.NO_SHOW) return
  if (!(appointment.deposit?.amount > 0) || service?.currency !== 'USD') return
  throw new ApiError(409, 'This visit holds a deposit in pounds and its service is now priced in dollars; remove the deposit first')
}

/** A no-show is only known once the visit's time has come (clinic time). */
async function assertNoShowDue(clinicId, status, startAt) {
  if (status !== APPOINTMENT_STATUS.NO_SHOW) return
  const clinic = await Clinic.findById(clinicId).select('timezone')
  if (startAt > clinicNow(clinic?.timezone)) throw new ApiError(409, 'The visit has not started yet')
}

async function changeAppointmentStatusNow(clinicId, appointmentId, status, actorId = null, role = null) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  const apply = async () => {
    rejectReceptionFinish(role, appointment.status, status)
    if (appointment.status !== status) await assertNoShowDue(clinicId, status, appointment.startAt)
    if (appointment.status === APPOINTMENT_STATUS.NO_SHOW && appointment.deposit?.amount > 0) {
      assertDepositStillUsable(appointment, status, await Service.findOne({ _id: appointment.serviceId, clinicId }).select('currency'))
    }
    const newlyCancelled = isNewlyCancelled(appointment.status, status)
    if (retakesSlot(appointment.status, status)) {
      // Not onto a day the clinician called off (taking the day back lifts this first).
      await assertNotDayOff(clinicId, appointment.doctorId, appointment.date)
      // The slot may have been booked by someone else since the cancellation.
      if (!appointment.byArrival) await assertNoOverlap({
        clinicId,
        doctorId: appointment.doctorId,
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        ignoreId: appointment._id,
      })
    }
    if (isRestored(appointment.status, status)) appointment.reminderSentAt = null
    const statusChanged = appointment.status !== status
    await syncPackageForStatus(clinicId, appointment, status)
    stampVisit(appointment, status)
    appointment.status = status
    await settleArrivalNumber(clinicId, appointment)
    await appointment.save()
    await returnHeldPulses(clinicId, appointment)
    if (newlyCancelled) notifyCancellation(clinicId, [appointment])
    if (statusChanged) await notifyVisitStep(clinicId, appointment, status, actorId)
    return appointment.toSafeObject()
  }
  // Restoring a cancelled visit retakes its slot, and an arrival takes the next
  // number: both under the clinician's booking lock.
  const locked = retakesSlot(appointment.status, status) || needsArrivalNumber(appointment, status)
  return locked ? withDoctorLock(clinicId, appointment.doctorId, apply) : apply()
}

async function deleteAppointmentNow(clinicId, appointmentId) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  const [records, invoices] = await Promise.all([
    MedicalRecord.countDocuments({ clinicId, appointmentId }),
    Invoice.countDocuments({ clinicId, appointmentId }),
  ])
  if (records > 0 || invoices > 0) {
    throw new ApiError(409, 'Appointment is in use')
  }
  if (appointment.patientPackageId && appointment.status !== APPOINTMENT_STATUS.CANCELLED) {
    await restoreEnrollment(clinicId, appointment.patientPackageId)
  }
  const held = appointment.pulseDraws.map((draw) => ({ enrollmentId: draw.enrollmentId, pulses: draw.pulses }))
  await appointment.deleteOne()
  // Only once the visit is gone, so its pulses can't be given back twice.
  await restorePulses(clinicId, held)
  return { id: appointmentId }
}

/**
 * Cancels one appointment. For scope 'following' it also returns the later
 * open sessions of its series, which the caller cancels once this visit's
 * locks are released (see cancelAppointment).
 */
async function cancelAppointmentNow(clinicId, appointmentId, scope = 'one', role = null, { openOnly = false } = {}) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  // The patient's own link cancels only a visit that hasn't started; checked again here, under the lock.
  if (openOnly && !OPEN_STATUSES.includes(appointment.status)) {
    throw new ApiError(409, 'This visit cannot be cancelled')
  }
  rejectReceptionFinish(role, appointment.status, APPOINTMENT_STATUS.CANCELLED)
  let cancelled = 0
  let kept = 0
  const notify = []
  // With its later sessions, a visit billed for its pulses stays booked and the rest are still cancelled.
  const keepFirst = scope === 'following' && appointment.seriesId && (await billedWithPulses(clinicId, appointment))
  if (keepFirst) kept += 1
  else if (isNewlyCancelled(appointment.status, APPOINTMENT_STATUS.CANCELLED)) notify.push(appointment)
  if (!keepFirst && appointment.status !== APPOINTMENT_STATUS.CANCELLED) {
    await syncPackageForStatus(clinicId, appointment, APPOINTMENT_STATUS.CANCELLED)
    appointment.status = APPOINTMENT_STATUS.CANCELLED
    await appointment.save()
    await returnHeldPulses(clinicId, appointment)
    cancelled += 1
  }
  let later = []
  if (scope === 'following' && appointment.seriesId) {
    later = (await Appointment.find({
      clinicId,
      seriesId: appointment.seriesId,
      _id: { $ne: appointment._id },
      startAt: { $gt: appointment.startAt },
      status: { $in: OPEN_STATUSES },
    }).select('_id')).map((item) => item._id)
  }
  return { appointment, cancelled, kept, notify, later }
}

/**
 * Cancels one later session of a cancelled series, under its own locks and
 * read afresh. A session billed for its pulses is kept; one busy or gone is skipped.
 */
async function cancelLaterSession(clinicId, appointmentId) {
  try {
    return await withVisitWork(clinicId, appointmentId, async () => {
      const item = await Appointment.findOne({ _id: appointmentId, clinicId, status: { $in: OPEN_STATUSES } })
      if (!item) return { skipped: true }
      if (await billedWithPulses(clinicId, item)) return { kept: true }
      await syncPackageForStatus(clinicId, item, APPOINTMENT_STATUS.CANCELLED)
      item.status = APPOINTMENT_STATUS.CANCELLED
      await item.save()
      await returnHeldPulses(clinicId, item)
      return { item }
    })
  } catch (error) {
    // Gone meanwhile: nothing to cancel. Busy, or any other failure: still booked, and counted.
    if (error instanceof ApiError && error.statusCode === 404) return { skipped: true }
    if (!(error instanceof ApiError)) console.error('Could not cancel a later series session', String(appointmentId), error)
    return { kept: true }
  }
}

export async function getBookingByReference(reference) {
  const appointment = await Appointment.findOne({ bookingReference: reference })
  if (!appointment) {
    throw new ApiError(404, 'Booking not found')
  }
  return appointment
}

/**
 * Changes to one visit run one at a time, so a double click can't finish it
 * twice (and use two package sessions) or race an edit against a status change.
 */
function withVisitLock(clinicId, appointmentId, work) {
  return withRecordLock(
    Appointment,
    { _id: appointmentId, clinicId },
    'changeLockUntil',
    { busy: 'This visit is being updated; try again', missing: 'Appointment not found' },
    work,
  )
}

/**
 * Every change that can touch a visit's package use or pulses holds both its
 * change lock and its billing lock (always in that order): no two of them, nor
 * an invoice for it, ever run on one visit at once.
 */
function withVisitWork(clinicId, appointmentId, work) {
  return withVisitLock(clinicId, appointmentId, () => withBillingLock(clinicId, appointmentId, work))
}

export function updateAppointment(clinicId, appointmentId, ...rest) {
  return withVisitWork(clinicId, appointmentId, () => updateAppointmentNow(clinicId, appointmentId, ...rest))
}

export function changeAppointmentStatus(clinicId, appointmentId, ...rest) {
  return withVisitWork(clinicId, appointmentId, () => changeAppointmentStatusNow(clinicId, appointmentId, ...rest))
}

export function deleteAppointment(clinicId, appointmentId) {
  return withVisitWork(clinicId, appointmentId, () => deleteAppointmentNow(clinicId, appointmentId))
}

/**
 * Records the pulses a pulse-charged session used (laser), or clears them with
 * null. They come out of the patient's pulse packages for the service first;
 * the rest is billed at the service's price per pulse.
 */
async function recordPulsesNow(clinicId, appointmentId, pulses) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId })
  if (!appointment) throw new ApiError(404, 'Appointment not found')
  if ([APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW].includes(appointment.status)) {
    throw new ApiError(409, 'This visit did not take place')
  }
  // Clearing works whatever the service is now, so pulses are never stuck on a visit.
  if (pulses != null) {
    const service = await Service.findOne({ _id: appointment.serviceId, clinicId })
    if (!(service?.pricePerPulse > 0)) {
      throw new ApiError(400, 'This service is not charged by the pulse')
    }
  }
  if (await Invoice.exists({ clinicId, appointmentId: appointment._id, status: { $ne: INVOICE_STATUS.VOID } })) {
    throw new ApiError(409, 'This visit is already billed; cancel its invoice before changing the pulses')
  }
  // No other visit of the patient draws pulses meanwhile, so an undo below always fits.
  return withPulseLock(clinicId, appointment.patientId, async () => {
    const previous = appointment.pulseDraws.map((draw) => ({ enrollmentId: draw.enrollmentId, pulses: draw.pulses }))
    const returned = []
    let drawn = []
    try {
      for (const draw of previous) {
        // Only what really went back is taken back if the save fails.
        returned.push(...(await restorePulses(clinicId, [draw])))
      }
      if (returned.length < previous.length) {
        // Saving now would forget pulses still counted on a package.
        throw new ApiError(409, 'This visit\'s earlier pulses could not be given back to their package; contact support')
      }
      // A visit a contract pays for doesn't use up the patient's own packages.
      if (pulses > 0 && (appointment.payer ?? 'cash') !== 'contract') {
        drawn = await drawPulses(clinicId, appointment.patientId, appointment, pulses, { sameAs: previous })
      }
      // The service may have stopped being charged by the pulse meanwhile.
      if (pulses != null) {
        const current = await Service.findOne({ _id: appointment.serviceId, clinicId }).select('pricePerPulse')
        if (!(current?.pricePerPulse > 0)) throw new ApiError(409, 'This service is no longer charged by the pulse')
      }
      appointment.pulseDraws = drawn
      appointment.pulses = pulses
      await appointment.save()
    } catch (error) {
      // Put the packages back as the saved visit still has them.
      await restorePulses(clinicId, drawn)
      await retakePulses(clinicId, returned)
      throw error
    }
    return appointment.toSafeObject()
  })
}

export function recordPulses(clinicId, appointmentId, pulses) {
  return withVisitWork(clinicId, appointmentId, () => recordPulsesNow(clinicId, appointmentId, pulses))
}

export async function cancelAppointment(clinicId, appointmentId, scope = 'one', role = null, options = {}) {
  const first = await withVisitWork(clinicId, appointmentId, () => cancelAppointmentNow(clinicId, appointmentId, scope, role, options))
  // The rest of the series runs after the first visit's locks are released,
  // so a long series never outlasts them; patients are told even if one fails.
  const notify = [...first.notify]
  let { cancelled, kept } = first
  for (const id of first.later) {
    const result = await cancelLaterSession(clinicId, id)
    if (result.item) {
      notify.push(result.item)
      cancelled += 1
    } else if (result.kept) kept += 1
  }
  if (notify.length && !options.quiet) notifyCancellation(clinicId, notify)
  return { appointment: first.appointment.toSafeObject(), cancelled, kept }
}

/** Runs work on one visit under the same locks as every change to it (see withVisitWork). */
export function runOnVisit(clinicId, appointmentId, work) {
  return withVisitWork(clinicId, appointmentId, work)
}

/** The patient confirms a pending visit from their own link, under the visit's locks. */
export function confirmPendingVisit(clinicId, appointmentId) {
  return withVisitWork(clinicId, appointmentId, async () => {
    const updated = await Appointment.findOneAndUpdate(
      { _id: appointmentId, clinicId, status: APPOINTMENT_STATUS.PENDING },
      { $set: { status: APPOINTMENT_STATUS.CONFIRMED } },
      { new: true },
    )
    if (!updated) throw new ApiError(409, 'This visit cannot be confirmed')
    return updated
  })
}
