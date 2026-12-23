import {
  CalendarCheck,
  ChevronDown,
  Clock,
  HeartHandshake,
  LifeBuoy,
  Lock,
  Mail,
  MapPin,
  Phone,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import type { ClinicService, Specialty } from '../../../types/catalog.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import type { Department } from '../../../types/department.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { formatMoney } from '../../../utils/formatDate.ts'
import { servicePriceLabel } from '../../../utils/service-price.ts'
import { useBookingCopy } from '../hooks/use-booking-copy.ts'
import { DepartmentIcon } from './DepartmentIcon.tsx'
import { DoctorCard } from './DoctorCard.tsx'
import { WorkingHoursList } from './WorkingHoursList.tsx'

type MentalHealthLandingProps = {
  clinic: Clinic
  specialties: Specialty[]
  doctors: Doctor[]
  services: ClinicService[]
  onBook: () => void
  onDepartment: (department: Department) => void
  onDoctor: (doctorId: string, specialtyId: string) => void
}

const careDepartments = ['psychiatry', 'therapy'] as const
const visitSteps = ['request', 'confirm', 'firstSession', 'plan'] as const
const faqKeys = ['difference', 'whichFirst', 'confidential', 'sessionLength', 'howMany', 'cancel'] as const

const heroButton =
  'inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70'

const sectionTitle = 'text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50'

export function MentalHealthLanding({
  clinic,
  specialties,
  doctors,
  services,
  onBook,
  onDepartment,
  onDoctor,
}: MentalHealthLandingProps) {
  const { t, i18n } = useBookingCopy()
  const mh = (key: string, options: Record<string, unknown> = {}) => t(`booking.mentalHealth.${key}`, options)

  const paths = careDepartments
    .map((department) => {
      const departmentSpecialties = specialties.filter((item) => item.department === department)
      const departmentServices = services.filter((item) => item.active && item.department === department)
      // "From" the cheapest session in pounds: dollar sessions and ones charged by the pulse
      // (no set price) aren't compared with them.
      const priced = departmentServices.filter((item) => (item.currency ?? 'EGP') === 'EGP' && !(item.pricePerPulse > 0) && item.price > 0)
      const fromPrice = priced.length > 0 ? Math.min(...priced.map((item) => item.price)) : null
      return {
        department,
        specialties: departmentSpecialties,
        clinicians: doctors.filter((item) => item.department === department),
        fromPrice,
      }
    })
    .filter((path) => path.specialties.length > 0)

  const team = careDepartments
    .map((department) => ({ department, clinicians: doctors.filter((item) => item.department === department) }))
    .filter((group) => group.clinicians.length > 0)

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-800 via-emerald-700 to-cyan-800 px-6 py-10 text-white shadow-2xl shadow-teal-900/25 sm:px-10 sm:py-14">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.16),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(251,191,36,0.28),transparent_50%)]" />
        <span className="float-slow pointer-events-none absolute -top-12 end-0 h-48 w-48 rounded-full bg-amber-300/30 blur-2xl" />
        <span className="float-delayed pointer-events-none absolute -bottom-16 start-0 h-56 w-56 rounded-full bg-sky-300/25 blur-3xl" />
        <div className="relative z-10 grid gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
              <HeartHandshake className="h-3.5 w-3.5" aria-hidden />
              {mh('heroEyebrow')}
            </span>
            <div className="mt-5 flex items-center gap-4">
              {clinic.logo ? (
                <img src={clinic.logo} alt="" className="h-16 w-16 shrink-0 rounded-2xl bg-white object-contain p-1.5 shadow-lg shadow-teal-950/20" />
              ) : null}
              <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{clinic.name}</h1>
            </div>
            <p className="mt-3 text-xl font-medium text-teal-50 sm:text-2xl">{mh('heroTitle')}</p>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-teal-50/90">
              {clinic.description || mh('heroDescription')}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" className={cn(heroButton, 'bg-white text-teal-900 shadow-lg shadow-teal-950/25 hover:-translate-y-0.5 hover:bg-teal-50 motion-reduce:transform-none')} onClick={onBook}>
                {mh('bookCta')}
              </button>
              {paths.length > 0 ? (
                <button
                  type="button"
                  className={cn(heroButton, 'border border-white/40 text-white hover:bg-white/10')}
                  onClick={() => scrollTo('care-paths')}
                >
                  {mh('notSureCta')}
                </button>
              ) : null}
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-teal-50">
              {(['confidential', 'team', 'confirm'] as const).map((key) => (
                <li key={key} className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-200" aria-hidden />
                  {mh(`trust.${key}`)}
                </li>
              ))}
            </ul>
          </div>
          <div className="tilt-card rounded-3xl border border-white/30 bg-white/10 p-5 shadow-xl shadow-teal-950/30 backdrop-blur">
            <p className="text-sm font-semibold text-teal-50">{t('booking.contact')}</p>
            <ul className="mt-4 space-y-3 text-sm text-teal-50">
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>
                  {clinic.address}
                  {clinic.city ? `, ${clinic.city}` : ''}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0" aria-hidden />
                <a href={`tel:${clinic.phone}`} dir="ltr" className="hover:underline">
                  {clinic.phone}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0" aria-hidden />
                <a href={`mailto:${clinic.email}`} className="break-all hover:underline">
                  {clinic.email}
                </a>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Crisis notice: online booking is not an emergency service */}
      <section
        role="note"
        className="flex gap-3 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-4 text-sm text-amber-950 shadow-sm shadow-amber-900/10 dark:border-amber-900 dark:from-amber-950/50 dark:to-orange-950/30 dark:text-amber-100"
      >
        <LifeBuoy className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">{mh('crisis.title')}</p>
          <p className="mt-1 leading-relaxed">{mh('crisis.body')}</p>
          {clinic.phone ? (
            <a
              href={`tel:${clinic.phone}`}
              className="mt-2 inline-flex flex-wrap items-center gap-x-1.5 font-medium underline-offset-2 hover:underline"
            >
              <PhoneCall className="h-4 w-4 shrink-0" aria-hidden />
              {mh('crisis.callClinic')} <span dir="ltr" className="whitespace-nowrap">{clinic.phone}</span>
            </a>
          ) : null}
        </div>
      </section>

      {/* Care paths */}
      {paths.length > 0 ? (
        <section id="care-paths" className="scroll-mt-6 space-y-4">
          <div>
            <h2 className={sectionTitle}>{mh('paths.title')}</h2>
            <p className="mt-1 text-sm text-slate-500">{mh('paths.description')}</p>
          </div>
          <div className="stagger grid gap-4 md:grid-cols-2">
            {paths.map((path) => (
              <article key={path.department} className={cn(cardClass, 'tilt-card depth-panel flex flex-col p-5')}>
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
                      path.department === 'psychiatry'
                        ? 'bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-100'
                        : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-100',
                    )}
                  >
                    <DepartmentIcon department={path.department} className="h-6 w-6" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                      {t(`departments.${path.department}`)}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {mh(`paths.${path.department}.summary`)}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {mh('paths.chooseIf')}
                </p>
                <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                  {(['one', 'two', 'three'] as const).map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" aria-hidden />
                      {mh(`paths.${path.department}.${item}`)}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {path.specialties.map((specialty) => (
                    <span
                      key={specialty.id}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {contentText(t, specialty.nameKey, specialty.name)}
                    </span>
                  ))}
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
                  <span className="text-xs text-slate-500">
                    {path.clinicians.length === 1 ? mh('paths.clinicianOne') : mh('paths.clinicians', { count: path.clinicians.length })}
                    {path.fromPrice !== null
                      ? ` · ${mh('paths.from', { price: formatMoney(path.fromPrice, i18n.language) })}`
                      : ''}
                  </span>
                  <Button onClick={() => onDepartment(path.department)}>
                    {mh(`paths.${path.department}.cta`)}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* Team */}
      {team.length > 0 ? (
        <section className="space-y-5">
          <div>
            <h2 className={sectionTitle}>{mh('team.title')}</h2>
            <p className="mt-1 text-sm text-slate-500">{mh('team.description')}</p>
          </div>
          {team.map((group) => (
            <div key={group.department} className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                <DepartmentIcon department={group.department} className="h-4 w-4 text-teal-700" />
                {mh(`team.${group.department}`)}
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {group.clinicians.map((doctor) => (
                  <DoctorCard
                    key={doctor.id}
                    doctor={doctor}
                    specialty={specialties.find((item) => item.id === doctor.specialtyId)}
                    fee={
                      services.find((item) => doctor.serviceIds.includes(item.id) && item.specialtyId === doctor.specialtyId)
                      ?? services.find((item) => doctor.serviceIds.includes(item.id))
                    }
                    onSelect={() => onDoctor(doctor.id, doctor.specialtyId)}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {/* What to expect */}
      <section className="space-y-4">
        <div>
          <h2 className={sectionTitle}>{mh('visit.title')}</h2>
          <p className="mt-1 text-sm text-slate-500">{mh('visit.description')}</p>
        </div>
        <ol className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {visitSteps.map((step, index) => {
            const Icon = [CalendarCheck, Phone, Users, Sparkles][index]
            return (
              <li key={step} className={cn(cardClass, 'tilt-card depth-panel p-4')}>
                <span className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-700 text-sm font-semibold text-white">
                    {index + 1}
                  </span>
                  <Icon className="h-4 w-4 text-teal-700 dark:text-teal-300" aria-hidden />
                </span>
                <p className="mt-3 font-semibold text-slate-900 dark:text-slate-50">{mh(`visit.${step}.title`)}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {mh(`visit.${step}.body`)}
                </p>
              </li>
            )
          })}
        </ol>
      </section>

      {/* Privacy + services + hours */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className={cn(cardClass, 'tilt-card depth-panel p-5')}>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
            <Lock className="h-4 w-4 text-teal-700 dark:text-teal-300" aria-hidden />
            {mh('privacy.title')}
          </h2>
          <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {(['one', 'two', 'three'] as const).map((item) => (
              <li key={item} className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                {mh(`privacy.${item}`)}
              </li>
            ))}
          </ul>
        </div>
        <div className={cn(cardClass, 'tilt-card depth-panel p-5')}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{mh('servicesTitle')}</h2>
          {services.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">{mh('noServices')}</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {services.map((service) => (
                <li key={service.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block text-slate-800 dark:text-slate-100">
                      {contentText(t, service.nameKey, service.name)}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3 w-3" aria-hidden />
                      {mh('minutes', { count: service.durationMinutes })}
                      {service.department !== 'general' ? ` · ${t(`departments.${service.department}`)}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium text-slate-900 dark:text-slate-50">
                    {servicePriceLabel(t, service, i18n.language)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={cn(cardClass, 'tilt-card depth-panel p-5')}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{t('booking.workingHours')}</h2>
          <div className="mt-3">
            <WorkingHoursList hours={clinic.workingHours} />
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="space-y-4">
        <h2 className={sectionTitle}>{mh('faq.title')}</h2>
        <div className={cn(cardClass, 'divide-y divide-slate-100 dark:divide-slate-800')}>
          {faqKeys.map((key) => (
            <details key={key} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-slate-900 dark:text-slate-50 [&::-webkit-details-marker]:hidden">
                {mh(`faq.${key}.q`)}
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{mh(`faq.${key}.a`)}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Closing CTA */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-700 via-cyan-700 to-sky-800 px-6 py-10 text-center text-white shadow-xl shadow-teal-900/20">
        <span className="float-slow pointer-events-none absolute -top-10 start-0 h-32 w-32 rounded-full bg-amber-300/30 blur-2xl" />
        <span className="float-delayed pointer-events-none absolute -bottom-12 end-0 h-36 w-36 rounded-full bg-fuchsia-300/25 blur-3xl" />
        <h2 className="relative text-xl font-semibold">{mh('closing.title')}</h2>
        <p className="relative mx-auto mt-2 max-w-xl text-sm text-teal-50">{mh('closing.body')}</p>
        <button type="button" className={cn(heroButton, 'relative mt-5 bg-white text-teal-900 shadow-lg shadow-teal-950/25 hover:-translate-y-0.5 hover:bg-teal-50 motion-reduce:transform-none')} onClick={onBook}>
          {mh('bookCta')}
        </button>
      </section>
    </div>
  )
}
