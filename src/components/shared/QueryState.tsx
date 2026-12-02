import type { ReactNode } from 'react'
import { getApiErrorMessage } from '../../lib/api.ts'
import { ErrorState } from '../common/ErrorState.tsx'
import { LoadingState } from '../common/LoadingState.tsx'

type QueryStateProps = {
  isLoading: boolean
  isError: boolean
  error?: unknown
  onRetry: () => void
  children: ReactNode
}

export function QueryState({ isLoading, isError, error, onRetry, children }: QueryStateProps) {
  if (isLoading) {
    return <LoadingState />
  }

  if (isError) {
    return <ErrorState message={getApiErrorMessage(error, '') || undefined} onRetry={onRetry} />
  }

  return children
}
