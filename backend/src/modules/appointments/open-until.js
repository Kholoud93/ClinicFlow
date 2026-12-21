import { combineDateTime, openHours } from '../../utils/hours.js'
import { Doctor } from '../doctors/doctor.model.js'

const doctorKey = (item) => String(item.doctorId?._id ?? item.doctorId)

/**
 * When each visit stops being upcoming, as a clinic-local time like startAt.
 * A timed visit stops at its end. A visit with a clinician who sees patients
 * in arrival order is filed at the opening time, but it stays open until that
 * clinician's day closes.
 * Returns a function from a visit to that time, after loading the working hours it needs.
 */
export async function openUntil(clinicId, appointments) {
  const ids = [...new Set(appointments.filter((item) => item.byArrival).map(doctorKey))]
  const doctors = ids.length ? await Doctor.find({ clinicId, _id: { $in: ids } }).select('workingHours') : []
  const hours = new Map(doctors.map((doctor) => [String(doctor._id), doctor.workingHours ?? []]))
  return (item) => {
    if (!item.byArrival) return item.endAt
    const close = openHours(hours.get(doctorKey(item)) ?? [], item.date)?.close
    return close ? combineDateTime(item.date, close) : item.endAt
  }
}

/**
 * The visits still to come at `now`: a timed visit that hasn't started, an
 * arrival-order one while its clinician's day is still open.
 */
export async function stillUpcoming(clinicId, appointments, now) {
  const until = await openUntil(clinicId, appointments)
  return appointments.filter((item) => (item.byArrival ? until(item) > now : item.startAt > now))
}
