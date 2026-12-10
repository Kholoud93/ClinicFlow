import { QueryClientProvider } from '@tanstack/react-query'
import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Toaster } from 'sonner'
import { OfflineBanner } from '../components/shared/OfflineBanner.tsx'
import { AuthProvider } from '../features/auth/auth-context.tsx'
import { ThemeProvider } from '../features/settings/theme-context.tsx'
import { queryClient } from '../lib/query-client.ts'

function AppToaster() {
  const { i18n } = useTranslation()
  return (
    <Toaster
      dir={i18n.dir()}
      position="top-center"
      richColors
      closeButton
      style={{ fontFamily: 'inherit', '--width': '420px' } as CSSProperties}
    />
  )
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <QueryClientProvider client={queryClient}>
          <OfflineBanner />
          {children}
          <AppToaster />
        </QueryClientProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
