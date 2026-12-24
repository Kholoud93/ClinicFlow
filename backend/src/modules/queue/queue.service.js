import { APPOINTMENT_STATUS, DEPARTMENT } from '../../constants/roles.js'
import { Appointment } from '../appointments/appointment.model.js'
import { addDays } from '../../utils/clinic-time.js'
import { combineDateTime } from '../../utils/hours.js'

/**
 * A clinic day's visits: its own, and the day before's that run past midnight into it
 * (25:00 is 01:00 here), so the desk keeps them after the date turns.
 */
export function onClinicDay(date) {
  return {
    $or: [
      { date },
      { date: addDays(date, -1), byArrival: { $ne: true }, startAt: { $gte: combineDateTime(date, '00:00') } },
    ],
  }
}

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
 */
export function buildQueues(visits, now = new Date(), realNow = new Date()) {
  // `now` is the clinic's local clock, the same form as stored visit times;
  // `realNow` is the actual instant, the same form as startedAt.
  const byDoctor = new Map()
  for (const visit of visits) {
    const booked = [PENDING, CONFIRMED].includes(visit.status)
    if (!booked && ![ARRIVED, IN_SESSION].includes(visit.status)) continue
    // Arrival order has no hour to be late for: booked patients stay in line all day.
    if (booked && ((!visit.byArrival && visit.startAt < now - BOOKED_GRACE) || visit.startAt > now.getTime() + BOOKED_LOOKAHEAD)) continue
    const key = String(visit.doctorId?._id ?? visit.doctorId)
    const row = byDoctor.get(key) ?? { doctorId: key, doctor: visit.doctorId, inSession: [], waiting: [], booked: [] }
    row[booked ? 'booked' : visit.status === IN_SESSION ? 'inSession' : 'waiting'].push(visit)
    byDoctor.set(key, row)
  }
  const positions = new Map()
  const numbers = arrivalNumbers(visits)
  for (const row of byDoctor.values()) {
    // Seen in arrival order: together at the earliest time they were filed under
    // (hours may have changed during the day), by the number each was given.
    const opening = Math.min(...row.waiting.filter((item) => item.byArrival).map((item) => item.startAt.getTime()))
    const keyOf = (item) => (item.byArrival
      ? [opening, 0, numbers.get(String(item._id)) ?? Infinity, String(item._id)]
      : [item.startAt.getTime(), 1, item.arrivedAt?.getTime() ?? 0, String(item._id)])
    row.waiting.sort((a, b) => compareKeys(keyOf(a), keyOf(b)))
    let wait = row.inSession.reduce((sum, item) => {
      const elapsed = item.startedAt ? (realNow - item.startedAt) / MINUTE : 0
      return sum + Math.max(0, minutesOf(item) - elapsed)
    }, 0)
    row.waiting.forEach((item, index) => {
      if (keepsBookedTime(item)) wait = Math.max(wait, (item.startAt - now) / MINUTE)
      positions.set(String(item._id), { ahead: row.inSession.length + index, waitMinutes: Math.round(wait) })
      wait += minutesOf(item)
    })
    // Arrival order: those not here yet in the order they booked, as on the board.
    const bookedKey = (item) => (item.byArrival
      ? [0, item.createdAt?.getTime() ?? 0, String(item._id)]
      : [1, item.startAt.getTime(), String(item._id)])
    row.booked.sort((a, b) => compareKeys(bookedKey(a), bookedKey(b)))
    row.booked.forEach((item, index) => {
      const untilStart = Math.max(0, (item.startAt - now) / MINUTE)
      const ahead = row.inSession.length + row.waiting.length + index
      positions.set(String(item._id), { ahead, waitMinutes: Math.round(Math.max(wait, untilStart)), booked: true })
      wait = Math.max(wait, untilStart) + minutesOf(item)
    })
  }
  return { byDoctor, positions }
}

/**
 * For clinicians seen in arrival order: each patient's number on the day, the
 * one given when they arrived and kept since. A visit that arrived before
 * numbers were kept counts its place among everyone who arrived that day.
 */
export function arrivalNumbers(visits) {
  const numbers = new Map()
  const byDoctor = new Map()
  for (const visit of visits) {
    if (!visit.byArrival || !visit.arrivedAt) continue
    const key = String(visit.doctorId?._id ?? visit.doctorId)
    byDoctor.set(key, [...(byDoctor.get(key) ?? []), visit])
  }
  for (const list of byDoctor.values()) {
    list.sort((a, b) => a.arrivedAt - b.arrivedAt || String(a._id).localeCompare(String(b._id)))
    const used = new Set(list.map((visit) => visit.arrivalNumber).filter(Boolean))
    list.forEach((visit, index) => {
      let number = visit.arrivalNumber
      if (!number) {
        // Their place in arrival order, unless someone already holds it: then the next free one.
        number = index + 1
        if (used.has(number)) number = Math.max(...used) + 1
        used.add(number)
      }
      numbers.set(String(visit._id), number)
    })
  }
  return numbers
}

/** Compares two sort keys (arrays) part by part; Infinity sorts last without NaN. */
export function compareKeys(a, b) {
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] < b[index]) return -1
    if (a[index] > b[index]) return 1
  }
  return 0
}

/** The queue position of every patient waiting at the clinic on a day, and of those due soon. */
export async function queuePositions(clinicId, date, now = new Date()) {
  const visits = await Appointment.find({ clinicId, ...onClinicDay(date), status: { $in: [PENDING, CONFIRMED, ARRIVED, IN_SESSION] } }).select('doctorId department status startAt endAt arrivedAt startedAt byArrival arrivalNumber createdAt')
  return buildQueues(visits, now).positions
}
