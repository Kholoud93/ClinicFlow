import { differenceInYears, format, subYears } from 'date-fns'
import { parseDateOnly } from './formatDate.ts'

/** Whole years since a birth date (YYYY-MM-DD), or null without one. */
export function ageFromBirth(dateOfBirth: string, today = new Date()): number | null {
  if (!dateOfBirth) return null
  return differenceInYears(today, parseDateOnly(dateOfBirth))
}

/**
 * A birth date for an age typed in: the one already on file when it still gives that
 * age, otherwise the same day that many years ago.
 */
export function birthFromAge(age: number, current = '', today = new Date()): string {
  if (current && ageFromBirth(current, today) === age) return current
  return format(subYears(today, age), 'yyyy-MM-dd')
}
