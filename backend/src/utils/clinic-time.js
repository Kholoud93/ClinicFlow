// Appointment times are stored as the clinic's wall-clock time written into
// UTC fields (10:00 at the clinic is saved as 10:00Z). These helpers give the
// current moment in that same form, so it can be compared with startAt.

const FALLBACK_TIMEZONE = 'Africa/Cairo'

function formatter(timezone) {
  const options = {
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }
  try {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: timezone || FALLBACK_TIMEZONE })
  } catch {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: FALLBACK_TIMEZONE })
  }
}

/** The clinic's current local time, expressed in the stored (UTC-field) form. */
export function clinicNow(timezone, at = new Date()) {
  const parts = formatter(timezone).formatToParts(at)
  const get = (type) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')))
}

/** Today's date at the clinic, as YYYY-MM-DD. */
export function clinicToday(timezone, at = new Date()) {
  return clinicNow(timezone, at).toISOString().slice(0, 10)
}

export function addDays(date, days) {
  const value = new Date(`${date}T00:00:00.000Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}
