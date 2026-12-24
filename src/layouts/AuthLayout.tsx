import { CalendarDays, HeartPulse, Users } from 'lucide-react'
import { BrandMark } from '../components/brand/BrandMark.tsx'
import { Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../components/shared/LanguageSwitcher.tsx'
import { ThemeToggle } from '../components/shared/ThemeToggle.tsx'
import { LegalLinks } from '../features/legal/LegalPage.tsx'
import { useEffect } from 'react'
import { clinicSlugForHost } from '../config/clinic-domains.ts'
import { useBookingPortal } from '../features/booking/hooks/use-booking-portal.ts'
import { useClinicBrand } from '../hooks/use-clinic-brand.ts'

export function AuthLayout() {
  const { t } = useTranslation()
  const location = useLocation()
  // On a clinic's own domain the sign-in page carries the clinic's name, logo and colours.
  const ownSlug = clinicSlugForHost()
  const portal = useBookingPortal(ownSlug)
  const clinic = ownSlug ? portal.data?.clinic : null
  useClinicBrand(ownSlug ? clinic : null)
  const name = clinic?.name ?? ''
  const logo = ownSlug ? '/brand/hamza-mark.png' : ''
  useEffect(() => {
    if (!name) return
    const previous = document.title
    document.title = name
    return () => {
      document.title = previous
    }
  }, [name])
  const mark = (size: string) => logo
    ? <img src={logo} alt="" className={`${size} shrink-0 rounded-xl bg-white object-contain p-1 shadow-lg shadow-amber-900/15`} />
    : <BrandMark tone="light" className={`${size} shadow-lg shadow-teal-950/20`} />

  return (
    <div className="app-canvas min-h-screen lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className={`relative hidden overflow-hidden bg-gradient-to-br p-12 lg:flex lg:flex-col lg:justify-between ${ownSlug ? 'clinic-panel from-[#fdf6e0] via-[#f8e7b0] to-[#f1d78a] dark:from-[#2a2110] dark:via-[#3a2d12] dark:to-[#4a3812]' : 'from-teal-700 via-cyan-700 to-sky-800 text-white'}`}>
        <span className="float-slow pointer-events-none absolute -top-16 -start-10 h-56 w-56 rounded-full bg-amber-300/35 blur-2xl" />
        <span className="float-delayed pointer-events-none absolute -bottom-20 end-0 h-72 w-72 rounded-full bg-fuchsia-400/25 blur-3xl" />
        <span className="float-slow pointer-events-none absolute top-1/3 end-8 h-24 w-24 rounded-full bg-white/15" />
        <div className="relative z-10 flex items-center gap-3">
          {mark('h-11 w-11')}
          <div>
            <p className="font-logo text-xl font-bold">{ownSlug ? name : t('appName')}</p>
            {ownSlug ? null : <p className="text-sm text-teal-100">{t('tagline')}</p>}
          </div>
        </div>
        <div className="stage-3d relative z-10 h-64 w-full">
          <div className="glass-slab slab-a">
            <CalendarDays className="h-5 w-5 shrink-0" />
            <span>{t('nav.appointments')}</span>
          </div>
          <div className="glass-slab slab-b">
            <Users className="h-5 w-5 shrink-0" />
            <span>{t('nav.patients')}</span>
          </div>
          <div className="glass-slab slab-c">
            <HeartPulse className="h-5 w-5 shrink-0" />
            <span>{t('nav.dashboard')}</span>
          </div>
        </div>
        <p className="relative z-10 max-w-sm text-2xl font-semibold leading-snug">{t(ownSlug ? 'auth.loginDescriptionClinic' : 'auth.loginDescription')}</p>
      </section>
      <section className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-4 py-4 sm:px-8">
          <p className="font-logo flex items-center gap-2 font-bold text-teal-800 lg:hidden dark:text-teal-200">{logo ? <img src={logo} alt="" className="h-8 w-8 shrink-0 object-contain" /> : <BrandMark className="h-8 w-8" />}{ownSlug ? name : t('appName')}</p>
          <div className="ms-auto flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
          <div key={location.pathname} className="page-enter login-stage w-full max-w-md">
            <Outlet />
            <LegalLinks className="mt-8 text-xs text-slate-500" />
          </div>
        </div>
      </section>
    </div>
  )
}
