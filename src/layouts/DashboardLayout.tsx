import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useCurrentClinic } from '../hooks/use-clinic.ts'
import { clinicTypeProfile } from '../types/clinic-type.ts'
import { Header } from './Header.tsx'
import { MobileNavigation } from './MobileNavigation.tsx'
import { clinicNav } from './navigation.tsx'
import { Sidebar } from './Sidebar.tsx'

export function DashboardLayout() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const clinic = useCurrentClinic()
  const profile = clinicTypeProfile(clinic.data?.type)
  const items = clinicNav.filter(
    (item) =>
      (!item.feature || (clinic.data && profile.features.includes(item.feature)))
      && (!item.roles || (clinic.data?.myRole && item.roles.includes(clinic.data.myRole))),
  )

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-3 focus:py-2"
      >
        {t('common.skip')}
      </a>
      <div className="lg:flex">
        <Sidebar items={items} eyebrow={t('appName')} title={clinic.data?.name ?? t('tagline')} />
        <div className="min-w-0 flex-1">
          <Header onMenu={() => setOpen(true)} settingsTo="/app/settings" />
          <main id="main" className="px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
      <MobileNavigation open={open} items={items} tone="light" onClose={() => setOpen(false)} />
    </div>
  )
}
