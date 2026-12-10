import { HeartHandshake, HeartPulse } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../../../components/shared/LanguageSwitcher.tsx'
import { useBookingCopy } from '../hooks/use-booking-copy.ts'

export function ClinicHeader({ clinicName, logo }: { clinicName?: string; logo?: string }) {
  const { t } = useTranslation()
  const { isMentalHealth } = useBookingCopy()
  const Icon = isMentalHealth ? HeartHandshake : HeartPulse

  return (
    <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link to="/login" className="group flex min-w-0 items-center gap-2">
          {logo ? (
            <img src={logo} alt="" className="h-10 w-10 shrink-0 rounded-2xl border border-amber-100 bg-white object-contain p-1 shadow-md shadow-amber-900/10" />
          ) : (
            <span className="logo-3d flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 via-cyan-500 to-sky-600 text-white shadow-md shadow-teal-700/30">
              <Icon className="h-5 w-5" />
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
              {clinicName || t('appName')}
            </span>
            <span className="block text-xs text-slate-500">{t('booking.poweredBy')}</span>
          </span>
        </Link>
        <LanguageSwitcher />
      </div>
    </header>
  )
}
