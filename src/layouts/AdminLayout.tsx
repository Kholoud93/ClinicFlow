import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { PageOutlet } from './PageOutlet.tsx'
import { useTranslation } from 'react-i18next'
import { Header } from './Header.tsx'
import { MobileNavigation } from './MobileNavigation.tsx'
import { adminNav } from './navigation.tsx'
import { Sidebar } from './Sidebar.tsx'
import { useClinicBrand } from '../hooks/use-clinic-brand.ts'

export function AdminLayout() {
  const { t } = useTranslation()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  useClinicBrand(null)

  return (
    <div className="app-canvas min-h-screen text-slate-900 dark:text-slate-100">
      <div className="lg:flex">
        <Sidebar items={adminNav} tone="ink" eyebrow={t('appName')} title={t('auth.platformDemo')} />
        <div className="min-w-0 flex-1">
          <Header onMenu={() => setOpen(true)} settingsTo="/admin" />
          <main id="main" className="px-4 py-6 sm:px-6 lg:px-8">
            <div key={location.pathname} className="page-enter mx-auto max-w-7xl">
              <PageOutlet />
            </div>
          </main>
        </div>
      </div>
      <MobileNavigation open={open} items={adminNav} tone="ink" onClose={() => setOpen(false)} />
    </div>
  )
}
