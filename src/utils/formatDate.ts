import { format, formatDistanceToNowStrict } from 'date-fns'
import { ar, enUS } from 'date-fns/locale'

export function parseDateOnly(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, (month ?? 1) - 1, day ?? 1)
}

export function isoDate(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function todayIso(): string {
  return isoDate(new Date())
}

/** The clinic's date and time now as 'YYYY-MM-DD HH:mm', to compare with a visit's date and time. */
export function clinicNowKey(timezone?: string): string {
  const now = new Date()
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: timezone || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((part) => [part.type, part.value]))
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`
  } catch {
    return format(now, 'yyyy-MM-dd HH:mm')
  }
}

/**
 * A visit's date and time ('HH:mm', past 24:00 for one running after midnight) as a
 * browser-local Date: hours from 24 on roll into the next day, as the server reads them.
 */
export function wallDate(date: string, time: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, 0, (hours ?? 0) * 60 + (minutes ?? 0))
}

/**
 * The clinic's wall-clock time now as a browser-local Date, to compare with visit times
 * read the same way (`new Date('YYYY-MM-DDTHH:mm:00')`) wherever the browser is.
 */
export function clinicWallNow(timezone?: string): Date {
  return new Date(`${clinicNowKey(timezone).replace(' ', 'T')}:00`)
}

/** Today's date (YYYY-MM-DD) at the clinic, wherever the browser is. */
export function clinicTodayIso(timezone?: string): string {
  if (!timezone) return todayIso()
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  } catch {
    return todayIso()
  }
}

function dateLocale(language: string) {
  return language.startsWith('ar') ? ar : enUS
}

export function formatDate(value: string, language = 'en'): string {
  const date = parseDateOnly(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return format(date, 'd MMM yyyy', { locale: dateLocale(language) })
}

/** A visit's date with its weekday, e.g. «الخميس 17 ديسمبر 2026». */
export function formatVisitDate(value: string, language = 'en'): string {
  const date = parseDateOnly(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return format(date, 'EEEE d MMM yyyy', { locale: dateLocale(language) })
}

export function formatAgo(value: string, language = 'en'): string {
  const date = parseDateOnly(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return formatDistanceToNowStrict(date, { addSuffix: true, locale: dateLocale(language) })
}

export function formatDay(value: string, language = 'en'): string {
  return format(parseDateOnly(value), 'd MMM', { locale: dateLocale(language) })
}

export function formatMonth(value: string, language = 'en'): string {
  return format(parseDateOnly(`${value.slice(0, 7)}-01`), 'MMM yyyy', {
    locale: dateLocale(language),
  })
}

/** A wall-clock time ('HH:mm') on the 12-hour clock: 3:30 م / 3:30 PM. */
export function formatTime(value: string, language = 'en'): string {
  const [hours, minutes] = value.split(':').map(Number)
  if (!Number.isFinite(hours)) return value
  // A visit running past midnight is stored as 24:xx and later.
  const hour = (hours ?? 0) % 24
  const suffix = language.startsWith('ar') ? (hour < 12 ? 'ص' : 'م') : hour < 12 ? 'AM' : 'PM'
  return `${hour % 12 || 12}:${String(minutes || 0).padStart(2, '0')} ${suffix}`
}

export function formatDateTime(date: string, time: string, language = 'en'): string {
  return `${formatDate(date, language)}, ${formatTime(time, language)}`
}

// Formats a full ISO timestamp (e.g. createdAt) in the viewer's time zone.
export function formatTimestamp(value: string, language = 'en'): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  if (language.startsWith('ar')) {
    // date-fns' pattern mixes Latin punctuation into Arabic text, which the browser reorders.
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(date)
  }
  return format(date, 'd MMM yyyy, p', { locale: dateLocale(language) })
}

export function formatMoney(amount: number, language = 'en', currency: 'EGP' | 'USD' = 'EGP'): string {
  // Arabic renders USD as "US$" glued to Arabic digits, which reads like a converted
  // pound figure. Spell the currency out instead so a dollar amount is unmistakable.
  if (currency === 'USD' && language.startsWith('ar')) {
    const value = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(amount)
    return `${value} دولار`
  }
  return new Intl.NumberFormat(language.startsWith('ar') ? 'ar-EG' : 'en-EG', {
    style: 'currency',
    currency,
    // '$' rather than 'US$'.
    currencyDisplay: currency === 'USD' ? 'narrowSymbol' : 'symbol',
    // Whole pounds show no decimals; a price like 1.5 per pulse keeps its piastres.
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)
}

export function formatNumber(amount: number, language = 'en'): string {
  return new Intl.NumberFormat(language.startsWith('ar') ? 'ar' : 'en').format(amount)
}
