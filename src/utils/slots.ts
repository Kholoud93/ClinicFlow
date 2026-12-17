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

export function listDaySlots(
  workingHours: WorkingHours[],
  appointments: Appointment[],
  doctorId: string,
  date: string,
  ignoreId?: string,
): DaySlot[] {
  const day = parseDateOnly(date).getDay() as Weekday
  const hours = workingHours.find((item) => item.day === day)

  if (!hours?.enabled) {
    return []
  }

  const slots: DaySlot[] = []

  for (let cursor = toMinutes(hours.start); cursor + 30 <= dayEnd(hours.start, hours.end); cursor += 30) {
    const time = fromMinutes(cursor)
    const taken = appointments.some(
      (appointment) =>
        appointment.id !== ignoreId &&
        appointment.doctorId === doctorId &&
        appointment.date === date &&
        appointment.time === time &&
        appointment.status !== 'cancelled',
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
): string[] {
  return listDaySlots(workingHours, appointments, doctorId, date, ignoreId)
    .filter((slot) => slot.available)
    .map((slot) => slot.time)
}

/** Free times for a test booked without a clinician: the clinic's hours, one visitor per test at a time. */
export function buildTestSlots(
  workingHours: WorkingHours[],
  appointments: Appointment[],
  serviceId: string,
  date: string,
): string[] {
  const sameTest = appointments
    .filter((appointment) => appointment.serviceId === serviceId)
    .map((appointment) => ({ ...appointment, doctorId: serviceId }))
  return buildSlots(workingHours, sameTest, serviceId, date)
}
