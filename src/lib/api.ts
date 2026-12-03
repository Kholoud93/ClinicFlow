import type { AxiosResponse } from 'axios'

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

export function getApiErrorMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error && 'response' in error) {
    const response = (error as {
      response?: { data?: { message?: string; errors?: Array<{ message: string }> } }
    }).response
    const first = response?.data?.errors?.[0]?.message
    return first || response?.data?.message || fallback
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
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
