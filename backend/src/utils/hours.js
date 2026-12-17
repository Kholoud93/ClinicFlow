const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]

export function defaultWorkingHours(start = '09:00', end = '17:00', closed = [5, 6]) {
  return WEEKDAYS.map((day) => ({
    day,
    enabled: !closed.includes(day),
    start,
    end,
  }))
}

export function toMinutes(value) {
  const [hours, minutes] = String(value).split(':').map(Number)
  return (hours || 0) * 60 + (minutes || 0)
}

export function fromMinutes(value) {
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/** The end of a working day in minutes; an end at or before the start (00:00) means midnight. */
export function dayEndMinutes(hours) {
  const start = toMinutes(hours.start)
  const end = toMinutes(hours.end)
  return end <= start ? end + 24 * 60 : end
}

/** When a working day opens and its last minute, or null on a day off. */
export function openHours(workingHours, date) {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay()
  const hours = workingHours.find((item) => item.day === day)
  if (!hours?.enabled) return null
  return { start: hours.start, close: fromMinutes(Math.min(dayEndMinutes(hours), 24 * 60 - 1)) }
}

export function isWithinWorkingHours(workingHours, date, startTime, endTime) {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay()
  const hours = workingHours.find((item) => item.day === day)
  if (!hours?.enabled) {
    return false
  }
  const start = toMinutes(startTime)
  const end = toMinutes(endTime)
  return start >= toMinutes(hours.start) && end <= dayEndMinutes(hours) && end > start
}

export function buildSlots(workingHours, date, durationMinutes, busyRanges) {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay()
  const hours = workingHours.find((item) => item.day === day)
  if (!hours?.enabled) {
    return []
  }

  const slots = []
  for (let cursor = toMinutes(hours.start); cursor + durationMinutes <= dayEndMinutes(hours); cursor += durationMinutes) {
    const start = fromMinutes(cursor)
    const end = fromMinutes(cursor + durationMinutes)
    const overlaps = busyRanges.some((range) => range.start < end && range.end > start)
    slots.push({ time: start, end, available: !overlaps })
  }
  return slots
}

export function combineDateTime(date, time, timezoneOffsetMinutes = 0) {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(Date.UTC(year, month - 1, day, hours, minutes) - timezoneOffsetMinutes * 60_000)
}
