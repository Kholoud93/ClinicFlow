import { APPOINTMENT_STATUS } from '../../constants/roles.js'
import { Appointment } from '../appointments/appointment.model.js'

const { ARRIVED, IN_SESSION } = APPOINTMENT_STATUS
const MINUTE = 60_000
const minutesOf = (item) => Math.max(5, Math.round((item.endAt - item.startAt) / MINUTE))

/**
 * Who is waiting for each clinician on a day, in the order they will go in:
 * by appointment time, then by when they arrived. For each patient waiting:
 * how many are before them (the one in session included) and roughly how long,
 * from what is left of the current session plus the visits ahead.
 */
export function buildQueues(visits, now = new Date()) {
  const byDoctor = new Map()
  for (const visit of visits) {
    if (![ARRIVED, IN_SESSION].includes(visit.status)) continue
    const key = String(visit.doctorId?._id ?? visit.doctorId)
    const row = byDoctor.get(key) ?? { doctorId: key, doctor: visit.doctorId, inSession: [], waiting: [] }
    row[visit.status === IN_SESSION ? 'inSession' : 'waiting'].push(visit)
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
      positions.set(String(item._id), { ahead: row.inSession.length + index, waitMinutes: Math.round(wait) })
      wait += minutesOf(item)
    })
  }
  return { byDoctor, positions }
}

/** The queue position of every patient waiting at the clinic on a day. */
export async function queuePositions(clinicId, date, now = new Date()) {
  const visits = await Appointment.find({ clinicId, date, status: { $in: [ARRIVED, IN_SESSION] } }).select('doctorId status startAt endAt arrivedAt startedAt')
  return buildQueues(visits, now).positions
}
