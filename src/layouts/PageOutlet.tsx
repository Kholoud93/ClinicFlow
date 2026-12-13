import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import { PageErrorBoundary } from '../components/common/PageErrorBoundary.tsx'
import { Spinner } from '../components/ui/Spinner.tsx'

/** The open page; while its code downloads the first time, a spinner shows inside the layout. */
export function PageOutlet() {
  return (
    <PageErrorBoundary>
      <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center"><Spinner /></div>}>
        <Outlet />
      </Suspense>
    </PageErrorBoundary>
  )
}
