import crypto from 'node:crypto'
import { APPOINTMENT_MODE, APPOINTMENT_STATUS, BOOKING_SOURCE } from '../../constants/roles.js'
import { addDays, clinicNow, clinicToday } from '../../utils/clinic-time.js'
import { combineDateTime, fromMinutes, isWithinWorkingHours, openHours, toMinutes } from '../../utils/hours.js'
import { Clinic } from '../clinics/clinic.model.js'
import { assertDollarServicesAllowed } from '../doctors/owner-clinician.js'
import { doctorMatcher, patientMatcher } from '../medical-records/record-import.service.js'
import { normalizeFileNumber, normalizePhone } from '../patients/patient-import.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'
import { Appointment } from './appointment.model.js'
import { DoctorDayOff } from './day-off.model.js'
import { withDoctorLock } from '../doctors/doctor-lock.js'
import { phoneDigits } from '../../utils/phone-digits.js'
import { ApiError } from '../../utils/api-error.js'

export const MAX_APPOINTMENT_IMPORT_ROWS = 300
const LAST_MINUTE = 23 * 60 + 59

/** The services a clinician can be booked for, each with its specialty, as a booking would allow. */
async function bookableServices(clinicId, doctor) {
  const [services, specialties] = await Promise.all([
    Service.find({ clinicId, _id: { $in: doctor.serviceIds }, active: true }).sort({ name: 1 }),
    Specialty.find({ clinicId, active: true }).select('department'),
  ])
  const specialtyById = new Map(specialties.map((item) => [item._id.toString(), item]))
  const result = []
  for (const service of services) {
    const specialty = specialtyById.get(service.specialtyId.toString())
    if (!specialty || !doctor.hasSpecialty(specialty._id)) continue
    try {
      await assertDollarServicesAllowed(clinicId, doctor, [service])
    } catch {
      continue
    }
    result.push({ service, specialty })
  }
  return result
}

/** The service chosen on screen when the clinician offers it, else their usual follow-up or session, else the first. */
function pickService(options, chosenId) {
  return (
    (chosenId && options.find((item) => item.service._id.toString() === chosenId)) ||
    options.find((item) => ['follow-up', 'session'].includes(item.service.visitType)) ||
    options[0] ||
    null
  )
}

/**
 * Brings upcoming bookings from another system (a Dentolize backup's
 * appointments.csv) into the schedule. Each row is matched to a patient by file
 * number or phone and to a clinician by name (or the one chosen on screen),
 * and booked for the service chosen for that clinician. Days already past,
 * bookings already brought in and times the clinician is already busy are left out.
 */
/** Saves one clinician's rows under their booking lock, checking each against what is booked now. */
async function saveRows(clinicId, doctorId, rows, toVisit) {
  const days = [...new Set(rows.map((item) => item.date))]
  const off = new Set((await DoctorDayOff.find({ clinicId, doctorId, date: { $in: days } }).select('date')).map((item) => item.date))
  // From the day before each: a visit can run past midnight into it.
  const current = (await Appointment.find({
    clinicId,
    doctorId,
    date: { $in: [...new Set([...days, ...days.map((day) => addDays(day, -1))])] },
    status: { $ne: APPOINTMENT_STATUS.CANCELLED },
  }).select('patientId date byArrival filedOnly startAt endAt')).map((item) => ({
    patientId: item.patientId.toString(), date: item.date, byArrival: Boolean(item.byArrival), filedOnly: Boolean(item.filedOnly), startAt: item.startAt, endAt: item.endAt,
  }))
  for (const item of rows) {
    const patientId = item.patient._id.toString()
    const same = item.byArrival
      ? current.some((other) => other.patientId === patientId && other.date === item.date)
      : current.some((other) => other.patientId === patientId && other.startAt.getTime() === item.startAt.getTime())
    if (off.has(item.date)) item.status = 'day-off'
    else if (same) item.status = 'duplicate'
    else if (!item.byArrival && current.some((other) => !other.byArrival && !other.filedOnly && other.startAt < item.endAt && other.endAt > item.startAt)) item.status = 'conflict'
    else {
      try {
        await Appointment.create(toVisit(item))
      } catch (error) {
        // Brought in by another import of the same file a moment ago.
        if (error?.code !== 11000) throw error
        item.status = 'duplicate'
        continue
      }
      item.status = 'created'
      current.push({ patientId, date: item.date, byArrival: item.byArrival, filedOnly: false, startAt: item.startAt, endAt: item.endAt })
    }
  }
}

export async function importAppointments(req, { rows, doctors: chosen = [], dryRun = false }) {
  const clinicId = req.clinicId
  const clinic = await Clinic.findById(clinicId).select('timezone')
  const today = clinicToday(clinic?.timezone)
  const now = clinicNow(clinic?.timezone)
  const { authorDoctor } = await doctorMatcher(clinicId, chosen, 'status serviceIds specialtyId specialtyIds byArrival workingHours')
  const serviceChoice = new Map(chosen.map((item) => [item.name.trim(), item.serviceId || null]))

  const parsed = rows.map((row) => ({
    line: row.line,
    sourceId: String(row.sourceId ?? '').trim().slice(0, 120),
    fileNumber: normalizeFileNumber(row.fileNumber ?? ''),
    phone: normalizePhone(row.phone ?? ''),
    patientName: String(row.patientName ?? '').trim().slice(0, 160),
    doctorName: String(row.doctor ?? '').trim().slice(0, 120),
    date: row.date,
    startTime: row.startTime,
    minutes: row.minutes ?? null,
    bookingStatus: row.status === APPOINTMENT_STATUS.CONFIRMED ? APPOINTMENT_STATUS.CONFIRMED : APPOINTMENT_STATUS.PENDING,
  }))

  const { patientByNumber, patientByPhone, patientsByPhone } = await patientMatcher(clinicId, parsed)

  // Each clinician named in the file, with the services they can be booked for.
  const perName = new Map()
  for (const item of parsed) {
    if (perName.has(item.doctorName)) continue
    const doctor = item.doctorName ? authorDoctor(item.doctorName) : null
    const options = doctor && doctor.status === 'active' ? await bookableServices(clinicId, doctor) : []
    perName.set(item.doctorName, { doctor, options, picked: doctor ? pickService(options, serviceChoice.get(item.doctorName)) : null, count: 0 })
  }

  // What each clinician already has booked over these days, to keep clear of it.
  const doctorIds = [...new Set([...perName.values()].map((entry) => entry.doctor?._id.toString()).filter(Boolean))]
  const dates = parsed.map((item) => item.date).filter((date) => date >= today).sort()
  const booked = doctorIds.length && dates.length
    ? await Appointment.find({
      clinicId,
      doctorId: { $in: doctorIds },
      status: { $ne: APPOINTMENT_STATUS.CANCELLED },
      // A test only filed under a clinician doesn't take their time.
      filedOnly: { $ne: true },
      // From the day before: a visit can run past midnight into the first day.
      date: { $gte: addDays(dates[0], -1), $lte: addDays(dates.at(-1), 1) },
    }).select('doctorId patientId date byArrival startAt endAt sourceId')
    : []
  // Days the clinicians called off: nothing is booked with them then.
  const daysOff = new Set(doctorIds.length && dates.length
    ? (await DoctorDayOff.find({ clinicId, doctorId: { $in: doctorIds }, date: { $gte: dates[0], $lte: dates.at(-1) } }).select('doctorId date'))
      .map((item) => `${item.doctorId}:${item.date}`)
    : [])
  const busy = new Map()
  const book = (doctorId, entry) => busy.set(doctorId, [...(busy.get(doctorId) ?? []), entry])
  for (const item of booked) book(item.doctorId.toString(), { patientId: item.patientId.toString(), date: item.date, byArrival: Boolean(item.byArrival), startAt: item.startAt, endAt: item.endAt })
  const sourceIds = parsed.map((item) => item.sourceId).filter(Boolean)
  const imported = new Set(
    sourceIds.length ? (await Appointment.find({ clinicId, sourceId: { $in: sourceIds } }).select('sourceId')).map((item) => item.sourceId) : [],
  )

  const results = parsed.map((item) => {
    const patient = (item.fileNumber && patientByNumber.get(item.fileNumber)) || patientByPhone(item.phone, item.patientName)
    const entry = perName.get(item.doctorName)
    entry.count += 1
    const sharedPhone = !patient && !item.fileNumber && !item.patientName && (patientsByPhone.get(phoneDigits(item.phone)) ?? []).length > 1
    const base = { ...item, patient, doctor: entry.doctor, picked: entry.picked }
    if (item.sourceId && imported.has(item.sourceId)) return { ...base, status: 'duplicate' }
    if (item.date < today) return { ...base, status: 'past' }
    if (sharedPhone) return { ...base, status: 'shared-phone' }
    if (!patient) return { ...base, status: 'no-patient' }
    if (!entry.doctor || entry.doctor.status !== 'active') return { ...base, status: 'no-doctor' }
    if (!entry.picked) return { ...base, status: 'no-service' }

    const { service } = entry.picked
    const doctorId = entry.doctor._id.toString()
    if (daysOff.has(`${doctorId}:${item.date}`)) return { ...base, status: 'day-off' }
    // A clinician seen in arrival order is booked for the day, filed at its opening time,
    // as a booking made here would be; the file's time doesn't apply.
    const byArrival = Boolean(entry.doctor.byArrival)
    const open = byArrival ? openHours(entry.doctor.workingHours ?? [], item.date) : null
    if (byArrival && !open) return { ...base, status: 'closed' }
    const startTime = byArrival ? open.start : item.startTime
    const length = !byArrival && item.minutes >= 5 && item.minutes <= 600 ? item.minutes : service.durationMinutes
    const endTime = fromMinutes(Math.min(toMinutes(startTime) + length, LAST_MINUTE))
    const startAt = combineDateTime(item.date, startTime)
    const endAt = combineDateTime(item.date, endTime)
    // Outside the clinician's hours, as a booking made here would be refused.
    if (!byArrival && !isWithinWorkingHours(entry.doctor.workingHours ?? [], item.date, startTime, endTime)) return { ...base, status: 'closed' }
    // Earlier today and already over: a timed visit once it starts, an arrival-order day once it closes.
    if ((byArrival ? combineDateTime(item.date, open.close) : startAt) <= now) return { ...base, status: 'past' }
    const theirs = busy.get(doctorId) ?? []
    if (byArrival) {
      // Booked here already: the same patient with the clinician that day.
      if (theirs.some((other) => other.patientId === patient._id.toString() && other.date === item.date)) return { ...base, status: 'duplicate' }
    } else {
      const overlapping = theirs.filter((other) => !other.byArrival && other.startAt < endAt && other.endAt > startAt)
      // Booked here already (by hand, or from another copy of the file): the same patient at the same time.
      if (overlapping.some((other) => other.patientId === patient._id.toString() && other.startAt.getTime() === startAt.getTime())) {
        return { ...base, status: 'duplicate' }
      }
      if (overlapping.length) return { ...base, status: 'conflict' }
    }
    if (item.sourceId) imported.add(item.sourceId)
    book(doctorId, { patientId: patient._id.toString(), date: item.date, byArrival, startAt, endAt })
    return { ...base, status: 'ready', byArrival, startTime, endTime, startAt, endAt }
  })

  let ready = results.filter((item) => item.status === 'ready')
  if (!dryRun && ready.length) {
    const toVisit = (item) => {
        const { service, specialty } = item.picked
        return {
          clinicId,
          patientId: item.patient._id,
          doctorId: item.doctor._id,
          specialtyId: specialty._id,
          serviceId: service._id,
          department: specialty.department,
          date: item.date,
          startTime: item.startTime,
          endTime: item.endTime,
          startAt: item.startAt,
          endAt: item.endAt,
          byArrival: item.byArrival,
          status: item.bookingStatus,
          source: BOOKING_SOURCE.RECEPTION,
          mode: service.mode || APPOINTMENT_MODE.IN_PERSON,
          visitType: service.visitType || 'follow-up',
          bookingReference: `CF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          createdBy: req.user._id,
          sourceId: item.sourceId || undefined,
        }
    }
    // Saved clinician by clinician under their booking lock, each row checked again inside
    // it against what is booked now: a day called off, a time taken, or the same booking made
    // meanwhile (by hand, or by another import of the file) is left out. A clinician whose
    // lock is busy has their rows left out as 'busy' rather than failing the whole import
    // after other clinicians' rows were saved.
    for (const doctorId of new Set(ready.map((item) => item.doctor._id.toString()))) {
      const theirs = ready.filter((item) => item.doctor._id.toString() === doctorId)
      try {
        await withDoctorLock(clinicId, doctorId, () => saveRows(clinicId, doctorId, theirs, toVisit))
      } catch (error) {
        if (!(error instanceof ApiError)) throw error
        for (const item of theirs) if (item.status === 'ready') item.status = 'busy'
      }
    }
    ready = results.filter((item) => item.status === 'created')
  }

  const count = (status) => results.filter((item) => item.status === status).length
  return {
    dryRun,
    total: results.length,
    ready: dryRun ? ready.length : 0,
    created: dryRun ? 0 : ready.length,
    duplicates: count('duplicate'),
    skipped: results.length - ready.length - count('duplicate'),
    doctors: [...perName.entries()].filter(([name]) => name).map(([name, entry]) => ({
      name,
      doctorId: entry.doctor?._id.toString() ?? null,
      serviceId: entry.picked?.service._id.toString() ?? null,
      count: entry.count,
    })),
    rows: results.map((item) => ({
      line: item.line,
      status: item.status,
      patientName: item.patient ? `${item.patient.firstName} ${item.patient.lastName}`.trim() : item.patientName,
      fileNumber: item.patient?.fileNumber ?? (item.fileNumber || null),
      date: item.date,
      startTime: item.startTime,
      doctor: item.doctorName,
    })),
  }
}
