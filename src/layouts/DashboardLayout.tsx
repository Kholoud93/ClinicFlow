import { useEffect, useState } from 'react'
import { CurrentSessionBar } from '../features/session/CurrentSessionBar.tsx'
import { useLocation } from 'react-router-dom'
import { PageOutlet } from './PageOutlet.tsx'
import { EmptyState } from '../components/ui/EmptyState.tsx'
import { useTranslation } from 'react-i18next'
import { useCurrentClinic, useSpecialties } from '../hooks/use-clinic.ts'
import { useClinicBrand } from '../hooks/use-clinic-brand.ts'
import { useClinicLook } from '../hooks/use-clinic-look.ts'
import { clinicBrand } from '../utils/clinic-brand.ts'
import { clinicLook } from '../utils/clinic-look.ts'
import { clinicTypeProfile } from '../types/clinic-type.ts'
import { Header } from './Header.tsx'
import { MobileNavigation } from './MobileNavigation.tsx'
import { clinicNav, navItemFor } from './navigation.tsx'
import { Sidebar } from './Sidebar.tsx'

export function DashboardLayout() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const clinic = useCurrentClinic()
  const location = useLocation()
  const specialties = useSpecialties()
  useClinicLook(clinicLook(clinic.data?.name, specialties.data?.filter((item) => !item.deleted)))
  useClinicBrand(clinic.data)
  const myRole = clinic.data?.myRole
  const section = navItemFor(location.pathname)
  // The server refuses these pages too; this avoids showing a page that cannot load.
  const granted = clinic.data?.myPermissions ?? []
  const forbidden = Boolean(
    myRole && ((section?.roles && !section.roles.includes(myRole)) || (section?.permission && !granted.includes(section.permission))),
  )
  // Until the member's permissions arrive, a gated page would fire requests the server then refuses.
  const waiting = !clinic.data && Boolean(section?.roles || section?.permission)
  const profile = clinicTypeProfile(clinic.data?.type)
  // Dr Hamza's clinic runs under its own name, without packages or insurance contracts.
  const ownBrand = clinicBrand(clinic.data) === 'gold'
  const hiddenForBrand = ownBrand ? ['/app/packages', '/app/contracts'] : []
  const clinicName = clinic.data?.name
  // And its name, not Eyadix, in the browser tab.
  useEffect(() => {
    if (!ownBrand || !clinicName) return
    const previous = document.title
    document.title = clinicName
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    const previousIcon = icon ? { href: icon.getAttribute('href'), type: icon.getAttribute('type') } : null
    if (icon) { icon.type = 'image/png'; icon.href = '/brand/hamza-icon-192-v2.png' }
    return () => {
      document.title = previous
      if (icon && previousIcon) {
        icon.setAttribute('href', previousIcon.href ?? '/favicon.svg')
        icon.setAttribute('type', previousIcon.type ?? 'image/svg+xml')
      }
    }
  }, [ownBrand, clinicName])
  const items = clinicNav.filter(
    (item) =>
      !hiddenForBrand.includes(item.to)
      && (!item.feature || (clinic.data && profile.features.includes(item.feature)))
      && (!item.roles || (clinic.data?.myRole && item.roles.includes(clinic.data.myRole)))
      && (!item.permission || granted.includes(item.permission)),
  )

  return (
    <div className="app-canvas min-h-screen text-slate-900 dark:text-slate-100">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-3 focus:py-2"
      >
        {t('common.skip')}
      </a>
      <div className="lg:flex">
        <Sidebar items={items} eyebrow={ownBrand ? clinic.data?.name ?? '' : t('appName')} title={ownBrand ? '' : clinic.data?.name ?? t('tagline')} logo={clinic.data?.logo} />
        <div className="min-w-0 flex-1">
          <Header onMenu={() => setOpen(true)} settingsTo="/app/settings" clinicLogo={clinic.data?.logo} clinicName={clinic.data?.name} />
          <CurrentSessionBar />
          <main id="main" className="px-4 py-6 sm:px-6 lg:px-8">
            <div key={location.pathname} className="page-enter mx-auto max-w-7xl">
              {forbidden ? <EmptyState title={t('common.noAccessTitle')} description={t('common.noAccess')} /> : waiting ? null : <PageOutlet />}
            </div>
          </main>
        </div>
      </div>
      <MobileNavigation open={open} items={items} tone="light" onClose={() => setOpen(false)} />
    </div>
  )
}
