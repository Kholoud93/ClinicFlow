import { HeartPulse } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../components/shared/LanguageSwitcher.tsx'

export function AuthLayout() {
  const { t } = useTranslation()

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] dark:bg-slate-950">
      <section className="hidden flex-col justify-between bg-teal-800 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
            <HeartPulse className="h-6 w-6" />
          </span>
          <div>
            <p className="text-lg font-semibold">{t('appName')}</p>
            <p className="text-sm text-teal-100">{t('tagline')}</p>
          </div>
        </div>
        <p className="max-w-sm text-2xl font-semibold leading-snug">{t('auth.loginDescription')}</p>
      </section>
      <section className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-4 py-4 sm:px-8">
          <p className="font-semibold text-teal-800 lg:hidden dark:text-teal-200">{t('appName')}</p>
          <LanguageSwitcher className="ms-auto" />
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
          <div className="w-full max-w-md">
            <Outlet />
            <p className="mt-6 text-sm text-slate-500">
              {t('auth.noAccount')}{' '}
              <Link to="/book/smile-clinic" className="font-medium text-teal-700 hover:underline">
                {t('auth.bookVisit')}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
