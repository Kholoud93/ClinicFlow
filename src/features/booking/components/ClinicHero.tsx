import { MapPin, Phone, Mail } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import type { Specialty, ClinicService } from '../../../types/catalog.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { useTilt } from '../../../components/ui/use-tilt.ts'
import { formatMoney } from '../../../utils/formatDate.ts'
import { DoctorCard } from './DoctorCard.tsx'
import { SpecialtyCard } from './SpecialtyCard.tsx'
import { WorkingHoursList } from './WorkingHoursList.tsx'

type ClinicHeroProps = {
  clinic: Clinic
  specialties: Specialty[]
  doctors: Doctor[]
  services: ClinicService[]
  onBook: () => void
  onSpecialty: (specialtyId: string) => void
  onDoctor: (doctorId: string, specialtyId: string) => void
}

export function ClinicHero({
  clinic,
  specialties,
  doctors,
  services,
  onBook,
  onSpecialty,
  onDoctor,
}: ClinicHeroProps) {
  const { t, i18n } = useTranslation()
  const tilt = useTilt<HTMLDivElement>()
  const featured = doctors.slice(0, 3)
  const initials = clinic.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-800 via-cyan-700 to-sky-800 px-6 py-10 text-white sm:px-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.18),transparent_40%),radial-gradient(circle_at_bottom_right,rgba(245,158,11,0.28),transparent_45%)]" />
        <span className="float-slow pointer-events-none absolute -top-12 -start-8 h-48 w-48 rounded-full bg-amber-300/30 blur-2xl" />
        <span className="float-delayed pointer-events-none absolute -bottom-16 end-0 h-56 w-56 rounded-full bg-fuchsia-300/25 blur-3xl" />
        <div className="relative z-10 grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <div>
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
              {t('booking.demoBadge')}
            </span>
            <div className="mt-5 flex items-center gap-4">
              <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white text-2xl font-semibold text-teal-900">
                {initials}
              </span>
              <div>
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{clinic.name}</h1>
                <p className="mt-1 text-teal-100">{clinic.city}, {clinic.country}</p>
              </div>
            </div>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-teal-50">
              {contentText(t, clinic.descriptionKey, clinic.description)}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button className="bg-white text-teal-900 hover:bg-teal-50" onClick={onBook}>
                {t('booking.bookCta')}
              </Button>
            </div>
          </div>
          <div
            ref={tilt.ref}
            className="tilt-card rounded-3xl bg-white/10 p-5 backdrop-blur"
            onPointerMove={tilt.onPointerMove}
            onPointerLeave={tilt.onPointerLeave}
          >
            <p className="text-sm font-semibold text-teal-50">{t('booking.contact')}</p>
            <ul className="mt-4 space-y-3 text-sm text-teal-50">
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{clinic.address}</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0" />
                <span dir="ltr">{clinic.phone}</span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0" />
                <span>{clinic.email}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className={cn(cardClass, 'p-5')}>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">{t('booking.workingHours')}</h2>
          <div className="mt-4">
            <WorkingHoursList hours={clinic.workingHours} />
          </div>
        </div>
        <div className={cn(cardClass, 'p-5')}>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">{t('booking.ourServices')}</h2>
          <ul className="mt-4 space-y-3">
            {services.map((service) => (
              <li key={service.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-slate-700 dark:text-slate-200">
                  {contentText(t, service.nameKey, service.name)}
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-50">
                  {formatMoney(service.price, i18n.language)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900 dark:text-slate-50">{t('booking.ourSpecialties')}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {specialties.map((specialty) => (
            <SpecialtyCard
              key={specialty.id}
              specialty={specialty}
              doctorCount={doctors.filter((doctor) => doctor.specialtyIds.includes(specialty.id)).length}
              onSelect={() => onSpecialty(specialty.id)}
            />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900 dark:text-slate-50">{t('booking.featuredDoctors')}</h2>
        <div className="grid gap-3">
          {featured.map((doctor) => {
            const specialty = specialties.find((item) => item.id === doctor.specialtyId)
            const fee = services.find((item) => doctor.serviceIds.includes(item.id))
            return (
              <DoctorCard
                key={doctor.id}
                doctor={doctor}
                specialty={specialty}
                fee={fee}
                onSelect={() => onDoctor(doctor.id, doctor.specialtyId)}
              />
            )
          })}
        </div>
        {featured.length === 0 ? (
          <p className="text-sm text-slate-500">{t('booking.noDoctors')}</p>
        ) : null}
      </section>
    </div>
  )
}
