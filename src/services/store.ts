import { seed, type ClinicDatabase } from '../data/seed.ts'

export const db: ClinicDatabase = structuredClone(seed)

export function read<T>(value: T): Promise<T> {
  return new Promise((resolve) => {
    window.setTimeout(() => resolve(structuredClone(value)), 160)
  })
}

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

export function digits(value: string): string {
  return value.replace(/\D/g, '')
}
