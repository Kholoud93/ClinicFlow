/** Form values are kept as strings; this turns one back into a number or null. */
export const toNumber = (value: string | undefined) => (value == null || value.trim() === '' ? null : Number(value))
export const toText = (value: unknown) => (value == null ? '' : String(value))

/** Whole days from one YYYY-MM-DD date to another. */
export function daysBetween(from: string, to: string) {
  const [a, b] = [from, to].map((value) => {
    const [year, month, day] = value.split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  })
  return Math.round((b - a) / 86_400_000)
}

export function addDays(date: string, days: number) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/** Where a reading turns abnormal: at the value (`from`) or only above it. */
export type Limit = { value: number; from?: boolean }
export const isHigh = (value: number | null | undefined, limit?: Limit) =>
  value != null && limit != null && (limit.from ? value >= limit.value : value > limit.value)
