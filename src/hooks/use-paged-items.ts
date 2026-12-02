import { useState } from 'react'

export function usePagedItems<T>(items: T[], resetKey: string, pageSize = 8) {
  const [state, setState] = useState({ page: 1, resetKey })

  if (state.resetKey !== resetKey) {
    setState({ page: 1, resetKey })
  }

  const pages = Math.max(1, Math.ceil(items.length / pageSize))
  const page = Math.min(state.page, pages)
  const start = (page - 1) * pageSize

  return {
    page,
    pages,
    items: items.slice(start, start + pageSize),
    total: items.length,
    setPage: (next: number) => setState({ page: next, resetKey }),
  }
}
