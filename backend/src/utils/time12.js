/** A wall-clock time ('HH:mm') on the 12-hour clock: 3:30 م in Arabic, 3:30 PM in English. */
export function time12(value, language = 'ar') {
  const [hours, minutes] = String(value ?? '').split(':').map(Number)
  if (!Number.isFinite(hours)) return value ?? ''
  const hour = hours % 24
  const suffix = language === 'en' ? (hour < 12 ? 'AM' : 'PM') : hour < 12 ? 'ص' : 'م'
  return `${hour % 12 || 12}:${String(minutes || 0).padStart(2, '0')} ${suffix}`
}
