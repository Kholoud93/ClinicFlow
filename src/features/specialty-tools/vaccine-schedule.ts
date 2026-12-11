/**
 * Egypt's routine (free, mandatory) childhood schedule from the Ministry of Health and Population,
 * from birth to 18 months. Polio: 7 oral doses plus 3 injected (IPV) at 2, 4 and 6 months.
 * Codes are stored on each given dose, so keep them stable when the schedule changes.
 */
export const VACCINE_SCHEDULE = [
  { months: 0, vaccines: ['hepb0', 'opv0', 'bcg'] },
  { months: 2, vaccines: ['opv1', 'ipv1', 'penta1'] },
  { months: 4, vaccines: ['opv2', 'ipv2', 'penta2'] },
  { months: 6, vaccines: ['opv3', 'ipv3', 'penta3'] },
  { months: 9, vaccines: ['opv4', 'vita1'] },
  { months: 12, vaccines: ['opv5', 'mmr1'] },
  { months: 18, vaccines: ['opv6', 'dtp4', 'mmr2', 'vita2'] },
] as const

export type ScheduledVaccine = (typeof VACCINE_SCHEDULE)[number]['vaccines'][number]

/** Days after the due date before a missing dose counts as late. */
export const LATE_AFTER_DAYS = 30

/** The day a dose is due: the birth date plus whole months (clamped to the month's last day). */
export function dueDate(dateOfBirth: string, months: number) {
  const [year, month, day] = dateOfBirth.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10)
}
