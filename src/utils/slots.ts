import type { Appointment } from '../types/appointment.types.ts'
import type { Weekday, WorkingHours } from '../types/doctor.types.ts'
import { parseDateOnly } from './formatDate.ts'

function toMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number)
  return (hours ?? 0) * 60 + (minutes ?? 0)
}

function fromMinutes(value: number): string {
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/** An end at or before the start (00:00) means the day runs until midnight. */
function dayEnd(start: string, end: string): number {
  const from = toMinutes(start)
  const to = toMinutes(end)
  return to <= from ? to + 24 * 60 : to
}

export type DaySlot = {
  time: string
  available: boolean
  /** The day itself, for a clinician who sees patients in arrival order. */
  byArrival?: boolean
}

/** A visit's end; one saved without it is taken to last 30 minutes. */
function visitEnd(appointment: Appointment): number {
  return appointment.endTime ? toMinutes(appointment.endTime) : toMinutes(appointment.time) + 30
}

/**
 * The day's times for a booking lasting `durationMinutes`, as the server offers them:
 * a time is taken when any visit of the clinician overlaps it. A test only filed under
 * the clinician doesn't take their time.
 */
export function listDaySlots(
  workingHours: WorkingHours[],
  appointments: Appointment[],
  doctorId: string,
  date: string,
  ignoreId?: string,
  durationMinutes = 30,
): DaySlot[] {
  const length = durationMinutes > 0 ? durationMinutes : 30
  const day = parseDateOnly(date).getDay() as Weekday
  const hours = workingHours.find((item) => item.day === day)

  if (!hours?.enabled) {
    return []
  }

  const slots: DaySlot[] = []

  for (let cursor = toMinutes(hours.start); cursor + length <= dayEnd(hours.start, hours.end); cursor += length) {
    const time = fromMinutes(cursor)
    const taken = appointments.some(
      (appointment) =>
        appointment.id !== ignoreId &&
        appointment.doctorId === doctorId &&
        appointment.date === date &&
        appointment.status !== 'cancelled' &&
        !appointment.filedOnly &&
        toMinutes(appointment.time) < cursor + length &&
        visitEnd(appointment) > cursor,
    )
    slots.push({ time, available: !taken })
  }

  return slots
}

export function buildSlots(
  workingHours: WorkingHours[],
  appointments: Appointment[],
  doctorId: string,
  date: string,
  ignoreId?: string,
  durationMinutes = 30,
): string[] {
  return listDaySlots(workingHours, appointments, doctorId, date, ignoreId, durationMinutes)
    .filter((slot) => slot.available)
    .map((slot) => slot.time)
}

/** Free times for a test booked without a clinician: the clinic's hours, one visitor per test at a time. */
export function buildTestSlots(
  workingHours: WorkingHours[],
  appointments: Appointment[],
  serviceId: string,
  date: string,
  durationMinutes = 30,
): string[] {
  // Every booking of the test counts here, those only filed under a clinician included.
  const sameTest = appointments
    .filter((appointment) => appointment.serviceId === serviceId)
    .map((appointment) => ({ ...appointment, doctorId: serviceId, filedOnly: false }))
  return buildSlots(workingHours, sameTest, serviceId, date, undefined, durationMinutes)
}
