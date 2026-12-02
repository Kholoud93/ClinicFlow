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

export type DaySlot = {
  time: string
  available: boolean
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

  for (let cursor = toMinutes(hours.start); cursor + 30 <= toMinutes(hours.end); cursor += 30) {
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
