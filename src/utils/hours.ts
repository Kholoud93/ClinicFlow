import type { Weekday, WorkingHours } from '../types/doctor.types.ts'

export function defaultWorkingHours(): WorkingHours[] {
  return ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((day) => ({
    day,
    enabled: day !== 5 && day !== 6,
    start: '09:00',
    end: '17:00',
  }))
}
