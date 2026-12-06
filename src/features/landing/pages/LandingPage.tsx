import {
  CalendarDays,
  ClipboardPlus,
  Globe2,
  HeartPulse,
  Languages,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
  Stethoscope,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../../../components/shared/LanguageSwitcher.tsx'
import { ThemeToggle } from '../../../components/shared/ThemeToggle.tsx'
import { buttonClassName } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'

const featureIcons = {
  dayBoard: CalendarDays,
  patients: Users,
  booking: Globe2,
  records: ClipboardPlus,
  billing: Receipt,
  finance: Wallet,
  staff: UserCog,
  catalog: Stethoscope,
  portal: LayoutDashboard,
  bilingual: Languages,
  tenants: ShieldCheck,
  audit: ShieldCheck,
} as const

const featureKeys = Object.keys(featureIcons) as Array<keyof typeof featureIcons>
const audienceKeys = ['reception', 'clinicians', 'owners'] as const

export function LandingPage() {
  const { t } = useTranslation()

  return (
    <div className="landing-page min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-8">
          <a href="#top" className="landing-brand flex items-center gap-2 text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
              <HeartPulse className="h-5 w-5" />
            </span>
            <span className="text-xl font-semibold tracking-tight">{t('appName')}</span>
          </a>
          <div className="flex items-center gap-2">
            <a
              href="#features"
              className="hidden rounded-xl px-3 py-2 text-sm font-medium text-white/90 hover:bg-white/10 sm:inline-flex"
            >
              {t('landing.navFeatures')}
            </a>
            <ThemeToggle className="border-white/20 bg-white/10 text-white hover:bg-white/20 dark:border-white/20 dark:text-white" />
            <LanguageSwitcher className="border-white/20 bg-white/10 text-white hover:bg-white/20 dark:border-white/20 dark:text-white" />
            <Link to="/login" className={cn(buttonClassName('secondary', 'sm'), 'border-white/30 bg-white text-teal-900 hover:bg-teal-50')}>
              {t('landing.navLogin')}
            </Link>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="landing-hero relative isolate min-h-[100svh] overflow-hidden">
          <div className="landing-hero-plane absolute inset-0" aria-hidden>
            <div className="landing-hero-board">
              <div className="landing-hero-board-row landing-hero-board-row-a" />
              <div className="landing-hero-board-row landing-hero-board-row-b" />
              <div className="landing-hero-board-row landing-hero-board-row-c" />
            </div>
          </div>
          <div className="relative z-10 mx-auto flex min-h-[100svh] max-w-6xl flex-col justify-center px-4 pb-20 pt-28 sm:px-8">
            <div className="max-w-2xl">
              <p className="landing-brand-mark text-5xl font-semibold tracking-tight text-white sm:text-6xl lg:text-7xl">
                {t('appName')}
              </p>
              <h1 className="landing-display mt-5 max-w-xl text-2xl font-semibold leading-snug text-white sm:text-3xl lg:text-4xl">
                {t('landing.heroHeadline')}
              </h1>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-teal-50/90 sm:text-lg">
                {t('landing.heroSub')}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/login" className={cn(buttonClassName('primary', 'md'), 'bg-white text-teal-950 hover:bg-teal-50')}>
                  {t('landing.ctaStart')}
                </Link>
                <a
                  href="#features"
                  className={cn(buttonClassName('ghost', 'md'), 'border border-white/25 bg-white/10 text-white hover:bg-white/20')}
                >
                  {t('landing.ctaExplore')}
                </a>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-4 py-20 sm:px-8 sm:py-24">
          <p className="text-sm font-semibold tracking-wide text-teal-700 dark:text-teal-300">{t('landing.featuresEyebrow')}</p>
          <h2 className="landing-display mt-3 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
            {t('landing.featuresTitle')}
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
            {t('landing.featuresSub')}
          </p>
          <ul className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {featureKeys.map((key) => {
              const Icon = featureIcons[key]
              return (
                <li key={key} className="landing-feature">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{t(`landing.features.${key}.title`)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {t(`landing.features.${key}.body`)}
                  </p>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="border-y border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-8 sm:py-24">
            <h2 className="landing-display max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
              {t('landing.audienceTitle')}
            </h2>
            <p className="mt-4 max-w-xl text-base text-slate-600 dark:text-slate-300">{t('landing.audienceSub')}</p>
            <ul className="mt-12 grid gap-8 lg:grid-cols-3">
              {audienceKeys.map((key) => (
                <li key={key} className="landing-audience border-s-4 border-teal-600 ps-5 dark:border-teal-400">
                  <h3 className="text-xl font-semibold">{t(`landing.audiences.${key}.title`)}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {t(`landing.audiences.${key}.body`)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-8 sm:py-24">
          <div className="landing-closing relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-800 via-cyan-700 to-sky-800 px-6 py-14 text-white sm:px-12">
            <span className="pointer-events-none absolute -top-16 -start-10 h-48 w-48 rounded-full bg-amber-300/25 blur-2xl" />
            <span className="pointer-events-none absolute -bottom-20 end-0 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
            <div className="relative z-10 max-w-2xl">
              <h2 className="landing-display text-3xl font-semibold tracking-tight sm:text-4xl">
                {t('landing.closingTitle')}
              </h2>
              <p className="mt-4 text-base leading-relaxed text-teal-50/90">{t('landing.closingSub')}</p>
              <Link
                to="/login"
                className={cn(buttonClassName('primary', 'md'), 'mt-8 bg-white text-teal-950 hover:bg-teal-50')}
              >
                {t('landing.closingCta')}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 px-4 py-8 dark:border-slate-800 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-sm text-slate-500">
          <p className="font-semibold text-teal-800 dark:text-teal-200">{t('appName')}</p>
          <nav className="flex items-center gap-4" aria-label={t('legal.label')}>
            <Link to="/privacy" className="hover:text-teal-700 dark:hover:text-teal-300">
              {t('landing.footerPrivacy')}
            </Link>
            <Link to="/terms" className="hover:text-teal-700 dark:hover:text-teal-300">
              {t('landing.footerTerms')}
            </Link>
            <Link to="/login" className="hover:text-teal-700 dark:hover:text-teal-300">
              {t('landing.navLogin')}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
