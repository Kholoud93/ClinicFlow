import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { AppProviders } from './app/providers.tsx'
import { AppRoutes } from './app/routes.tsx'
import { UnsavedChangesGuard } from './components/shared/UnsavedChangesGuard.tsx'
import { installUnsavedTracking } from './lib/unsaved.ts'

installUnsavedTracking()

// A data router, so leaving a page with unsaved typing can be stopped and asked about.
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <AppProviders>
        <AppRoutes />
        <UnsavedChangesGuard />
      </AppProviders>
    ),
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
