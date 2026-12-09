import type { AxiosResponse } from 'axios'
import { serverErrorsAr } from '../locales/server-errors.ar.ts'
import { i18n } from './i18n.ts'

/** The server's message in the interface language, when it has an Arabic wording. */
function localized(message: string | undefined) {
  if (!message) return undefined
  return i18n.language.startsWith('ar') ? serverErrorsAr[message] : message
}

export type ApiEnvelope<T> = {
  success: boolean
  message: string
  data: T
  meta?: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
  errors?: Array<{ path?: string; message: string }>
}

export function unwrapData<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  return response.data.data
}

export function unwrapList<T>(response: AxiosResponse<ApiEnvelope<T[]>>): T[] {
  return response.data.data ?? []
}

export function deleteErrorMessage(error: unknown, blocked: string, fallback: string) {
  if (typeof error === 'object' && error && 'response' in error) {
    const status = (error as { response?: { status?: number } }).response?.status
    if (status === 409 || status === 403) {
      return blocked
    }
  }
  return getApiErrorMessage(error, fallback)
}

/** The server's own message, untranslated, for code that reacts to a specific refusal. */
export function apiErrorText(error: unknown) {
  if (typeof error === 'object' && error && 'response' in error) {
    const data = (error as { response?: { data?: { message?: string; errors?: Array<{ message: string }> } } }).response?.data
    return data?.errors?.[0]?.message || data?.message || ''
  }
  return ''
}

export function getApiErrorMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error && 'response' in error) {
    const response = (error as {
      response?: { data?: { message?: string; errors?: Array<{ message: string }> } }
    }).response
    const first = response?.data?.errors?.[0]?.message
    const message = response?.data?.message
    // A field's own message first, then the overall one; in Arabic, only wordings we have.
    return localized(first) || localized(message) || (i18n.language.startsWith('ar') ? fallback : first || message || fallback)
  }
  // Errors raised in the browser carry internal codes (such as 'slot'), not wording for people.
  return fallback
}

export async function fetchAllPages<T>(
  loader: (page: number, limit: number) => Promise<{ items: T[]; totalPages: number }>,
  limit = 100,
) {
  const first = await loader(1, limit)
  const pages = Math.max(1, first.totalPages)
  if (pages === 1) {
    return first.items
  }
  const rest = await Promise.all(
    Array.from({ length: pages - 1 }, (_, index) => loader(index + 2, limit)),
  )
  return first.items.concat(...rest.map((page) => page.items))
}
