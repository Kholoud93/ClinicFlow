import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      // Moving between pages reuses what was loaded in the last two minutes; saving refreshes it.
      staleTime: 120_000,
    },
  },
})

export function refreshClinicData() {
  return queryClient.invalidateQueries()
}
