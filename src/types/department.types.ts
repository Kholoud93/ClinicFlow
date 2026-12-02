export const departments = ['general', 'psychiatry', 'therapy'] as const

export type Department = (typeof departments)[number]

export function isDepartment(value: unknown): value is Department {
  return typeof value === 'string' && (departments as readonly string[]).includes(value)
}
