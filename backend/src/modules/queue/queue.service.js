import { APPOINTMENT_STATUS, DEPARTMENT } from '../../constants/roles.js'
import { clinicNow } from '../../utils/clinic-time.js'
import { Appointment } from '../appointments/appointment.model.js'

const { ARRIVED, IN_SESSION, PENDING, CONFIRMED } = APPOINTMENT_STATUS
const MINUTE = 60_000
const minutesOf = (item) => Math.max(5, Math.round((item.endAt - item.startAt) / MINUTE))
// Booked patients who have not come yet get a place in line only around their time:
// from half an hour after it (they may be late) to two hours before it.
const BOOKED_GRACE = 30 * MINUTE
const BOOKED_LOOKAHEAD = 120 * MINUTE
// Therapy sessions keep their booked time: a patient who comes early waits for it.
const keepsBookedTime = (item) => item.department === DEPARTMENT.THERAPY

/**
 * Who is waiting for each clinician on a day, in the order they will go in:
 * by appointment time, then by when they arrived. For each patient waiting:
 * how many are before them (the one in session included) and roughly how long,
 * from what is left of the current session plus the visits ahead. Therapy
 * patients who came early also wait for their own appointment time.
 *
 * Patients booked for soon who have not arrived yet come after everyone at the
 * clinic, in appointment order, and never sooner than their own appointment
 * time. They are marked `booked`, so they can be told to set off.
 *
 * startAt/endAt hold the clinic's wall-clock time written as UTC, so they are
 * compared with the clinic's current time (`wall`); startedAt and arrivedAt are
 * real moments and are compared with the real `now`. Without a timezone the two
 * are the same.
 */
export function buildQueues(visits, now = new Date(), timezone = null) {
  const wall = timezone ? clinicNow(timezone, now) : now
  const byDoctor = new Map()
  for (const visit of visits) {
    const booked = [PENDING, CONFIRMED].includes(visit.status)
    if (!booked && ![ARRIVED, IN_SESSION].includes(visit.status)) continue
    if (booked && (visit.startAt < wall - BOOKED_GRACE || visit.startAt > wall.getTime() + BOOKED_LOOKAHEAD)) continue
    const key = String(visit.doctorId?._id ?? visit.doctorId)
    const row = byDoctor.get(key) ?? { doctorId: key, doctor: visit.doctorId, inSession: [], waiting: [], booked: [] }
    row[booked ? 'booked' : visit.status === IN_SESSION ? 'inSession' : 'waiting'].push(visit)
    byDoctor.set(key, row)
  }
  const positions = new Map()
  for (const row of byDoctor.values()) {
    row.waiting.sort((a, b) => a.startAt - b.startAt || (a.arrivedAt ?? 0) - (b.arrivedAt ?? 0))
    let wait = row.inSession.reduce((sum, item) => {
      const elapsed = item.startedAt ? (now - item.startedAt) / MINUTE : 0
      return sum + Math.max(0, minutesOf(item) - elapsed)
    }, 0)
    row.waiting.forEach((item, index) => {
      if (keepsBookedTime(item)) wait = Math.max(wait, (item.startAt - wall) / MINUTE)
      positions.set(String(item._id), { ahead: row.inSession.length + index, waitMinutes: Math.round(wait) })
      wait += minutesOf(item)
    })
    row.booked.sort((a, b) => a.startAt - b.startAt)
    row.booked.forEach((item, index) => {
      const untilStart = Math.max(0, (item.startAt - wall) / MINUTE)
      const ahead = row.inSession.length + row.waiting.length + index
      positions.set(String(item._id), { ahead, waitMinutes: Math.round(Math.max(wait, untilStart)), booked: true })
      wait = Math.max(wait, untilStart) + minutesOf(item)
    })
  }
  return { byDoctor, positions }
}

/** The queue position of every patient waiting at the clinic on a day, and of those due soon. */
export async function queuePositions(clinicId, date, now = new Date(), timezone = null) {
  const visits = await Appointment.find({ clinicId, date, status: { $in: [PENDING, CONFIRMED, ARRIVED, IN_SESSION] } }).select('doctorId department status startAt endAt arrivedAt startedAt')
  return buildQueues(visits, now, timezone).positions
}
