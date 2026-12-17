import {
  CalendarDays,
  ChevronDown,
  ClipboardPlus,
  Gift,
  Globe2,
  Languages,
  LayoutDashboard,
  MessageCircle,
  Receipt,
  ShieldCheck,
  Stethoscope,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react'
import { BrandMark } from '../../../components/brand/BrandMark.tsx'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../../../components/shared/LanguageSwitcher.tsx'
import { ThemeToggle } from '../../../components/shared/ThemeToggle.tsx'
import { buttonClassName } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'
import { useClinicBrand } from '../../../hooks/use-clinic-brand.ts'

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
  whatsappReminder: MessageCircle,
  freeSetup: Gift,
} as const

const featureKeys = Object.keys(featureIcons) as Array<keyof typeof featureIcons>
const featureTones = ['teal', 'sky', 'cyan', 'amber', 'emerald', 'ocean'] as const
const audienceKeys = ['reception', 'clinicians', 'owners'] as const
const audienceTones = ['teal', 'sky', 'amber'] as const

export function LandingPage() {
  const { t } = useTranslation()
  useClinicBrand(null)

  useEffect(() => {
    const nodes = document.querySelectorAll<HTMLElement>('[data-reveal]')
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      nodes.forEach((node) => node.classList.add('is-visible'))
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -4% 0px' },
    )
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="landing-page min-h-screen bg-[#f1f5f9] text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      <header className="landing-header absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:gap-4 sm:px-8 sm:py-5">
          <a href="#top" className="landing-brand flex min-w-0 items-center gap-2 text-white">
            <BrandMark tone="light" className="landing-logo h-9 w-9 sm:h-10 sm:w-10" />
            <span className="font-logo truncate text-lg font-bold sm:text-xl">{t('appName')}</span>
          </a>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <a
              href="#features"
              className="hidden rounded-xl px-3 py-2 text-sm font-medium text-white/90 transition hover:bg-white/10 sm:inline-flex"
            >
              {t('landing.navFeatures')}
            </a>
            <ThemeToggle className="h-9 w-9 shrink-0 border-white/20 bg-white/10 p-0 text-white hover:bg-white/20 dark:border-white/20 dark:text-white" />
            <LanguageSwitcher className="h-9 shrink-0 gap-1.5 border-white/20 bg-white/10 px-2.5 py-0 text-white hover:bg-white/20 [&_span]:hidden dark:border-white/20 dark:text-white sm:[&_span]:inline" />
            <Link to="/login" className={cn(buttonClassName('secondary', 'sm'), 'landing-cta-chip h-9 shrink-0 border-white/30 bg-white px-3 text-teal-900 hover:bg-teal-50')}>
              {t('landing.navLogin')}
            </Link>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="landing-hero relative isolate min-h-[100svh] overflow-hidden">
          <div className="landing-hero-plane absolute inset-0" aria-hidden>
            <span className="landing-orb landing-orb-a" />
            <span className="landing-orb landing-orb-b" />
            <span className="landing-orb landing-orb-c" />
            <div className="landing-hero-board">
              <div className="landing-hero-board-row landing-hero-board-row-a" />
              <div className="landing-hero-board-row landing-hero-board-row-b" />
              <div className="landing-hero-board-row landing-hero-board-row-c" />
            </div>
          </div>
          <div className="relative z-10 mx-auto flex min-h-[100svh] max-w-6xl flex-col justify-end px-4 pb-28 pt-24 sm:justify-center sm:px-8 sm:pb-24 sm:pt-28">
            <div className="landing-hero-copy-wrap w-full max-w-2xl">
              <p className="landing-brand-mark text-4xl font-semibold tracking-tight text-white sm:text-6xl lg:text-7xl">
                {t('appName')}
              </p>
              <h1 className="landing-display landing-hero-line mt-4 max-w-xl text-balance text-xl font-semibold leading-snug text-white sm:mt-5 sm:text-3xl lg:text-4xl">
                {t('landing.heroHeadline')}
              </h1>
              <p className="landing-hero-copy mt-3 max-w-lg text-pretty text-sm leading-relaxed text-teal-50/90 sm:mt-4 sm:text-lg">
                {t('landing.heroSub')}
              </p>
              <div className="landing-hero-actions mt-6 flex w-full flex-col gap-3 sm:mt-8 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                <Link to="/login" className={cn(buttonClassName('primary', 'md'), 'landing-cta-main w-full justify-center bg-white text-teal-950 hover:bg-teal-50 sm:w-auto')}>
                  {t('landing.ctaStart')}
                </Link>
                <a
                  href="#features"
                  className={cn(buttonClassName('ghost', 'md'), 'w-full justify-center border border-white/25 bg-white/10 text-white hover:bg-white/20 sm:w-auto')}
                >
                  {t('landing.ctaExplore')}
                </a>
              </div>
            </div>
            <a href="#features" className="landing-scroll-hint absolute inset-x-0 bottom-5 mx-auto flex w-fit flex-col items-center gap-1 text-teal-50/80 sm:bottom-8" aria-label={t('landing.ctaExplore')}>
              <ChevronDown className="h-5 w-5" />
            </a>
          </div>
        </section>

        <section id="features" className="landing-features-band relative overflow-hidden">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-24">
            <div data-reveal className="landing-reveal">
              <p className="text-sm font-semibold tracking-wide text-teal-700 dark:text-teal-300">{t('landing.featuresEyebrow')}</p>
              <h2 className="landing-display mt-3 max-w-2xl text-2xl font-semibold tracking-tight sm:text-4xl">
                {t('landing.featuresTitle')}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:mt-4 sm:text-base dark:text-slate-300">
                {t('landing.featuresSub')}
              </p>
            </div>
            <ul className="mt-8 grid gap-4 sm:mt-12 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {featureKeys.map((key, index) => {
                const Icon = featureIcons[key]
                const tone = featureTones[index % featureTones.length]
                return (
                  <li
                    key={key}
                    data-reveal
                    data-tone={tone}
                    className="landing-feature landing-reveal"
                    style={{ transitionDelay: `${Math.min(index, 8) * 55}ms` }}
                  >
                    <span className="landing-feature-icon">
                      <Icon className="h-5 w-5" strokeWidth={2.1} />
                    </span>
                    <h3 className="mt-5 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                      {t(`landing.features.${key}.title`)}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {t(`landing.features.${key}.body`)}
                    </p>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        <section className="landing-audience-band border-y border-teal-100/80 dark:border-slate-800">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-24">
            <div data-reveal className="landing-reveal">
              <h2 className="landing-display max-w-2xl text-2xl font-semibold tracking-tight sm:text-4xl">
                {t('landing.audienceTitle')}
              </h2>
              <p className="mt-3 max-w-xl text-sm text-slate-600 sm:mt-4 sm:text-base dark:text-slate-300">{t('landing.audienceSub')}</p>
            </div>
            <ul className="mt-8 grid gap-4 sm:mt-12 sm:gap-6 lg:grid-cols-3">
              {audienceKeys.map((key, index) => (
                <li
                  key={key}
                  data-reveal
                  data-tone={audienceTones[index]}
                  className="landing-audience landing-reveal"
                  style={{ transitionDelay: `${index * 90}ms` }}
                >
                  <span className="landing-audience-mark" aria-hidden />
                  <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                    {t(`landing.audiences.${key}.title`)}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {t(`landing.audiences.${key}.body`)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-24">
          <div data-reveal className="landing-closing landing-reveal relative overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-teal-800 via-cyan-700 to-sky-800 px-5 py-10 text-white sm:rounded-[2rem] sm:px-12 sm:py-14">
            <span className="landing-closing-glow pointer-events-none absolute -top-16 -start-10 h-48 w-48 rounded-full bg-amber-300/25 blur-2xl" />
            <span className="landing-closing-glow-b pointer-events-none absolute -bottom-20 end-0 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
            <div className="relative z-10 max-w-2xl">
              <h2 className="landing-display text-2xl font-semibold tracking-tight sm:text-4xl">
                {t('landing.closingTitle')}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-teal-50/90 sm:mt-4 sm:text-base">{t('landing.closingSub')}</p>
              <Link
                to="/login"
                className={cn(buttonClassName('primary', 'md'), 'landing-cta-main mt-6 w-full justify-center bg-white text-teal-950 hover:bg-teal-50 sm:mt-8 sm:w-auto')}
              >
                {t('landing.closingCta')}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 px-4 py-6 dark:border-slate-800 sm:px-8 sm:py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-3 text-sm text-slate-500 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
          <p className="font-logo flex items-center gap-2 font-bold text-teal-800 dark:text-teal-200"><BrandMark className="h-7 w-7" />{t('appName')}</p>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-label={t('legal.label')}>
            <Link to="/privacy" className="transition hover:text-teal-700 dark:hover:text-teal-300">
              {t('landing.footerPrivacy')}
            </Link>
            <Link to="/terms" className="transition hover:text-teal-700 dark:hover:text-teal-300">
              {t('landing.footerTerms')}
            </Link>
            <Link to="/login" className="transition hover:text-teal-700 dark:hover:text-teal-300">
              {t('landing.navLogin')}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
