import { Building2, Video } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ClinicService } from '../../../types/catalog.types.ts'
import { cn } from '../../../utils/cn.ts'
import { contentText } from '../../../utils/content.ts'
import { servicePriceLabel } from '../../../utils/service-price.ts'

type SessionTypeSelectorProps = {
  services: ClinicService[]
  value: string
  onChange: (serviceId: string) => void
  /** Leaves out how long the session lasts. */
  hideDuration?: boolean
}

/** Lets the patient choose between the clinician's session types, e.g. in clinic or online. */
export function SessionTypeSelector({ services, value, onChange, hideDuration = false }: SessionTypeSelectorProps) {
  const { t, i18n } = useTranslation()

  return (
    <div>
      <p className="mb-3 text-sm font-medium text-slate-700 dark:text-slate-200">{t('booking.pickSessionType')}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {services.map((service) => {
          const selected = value === service.id
          const Icon = service.mode === 'online' ? Video : Building2
          return (
            <button
              key={service.id}
              type="button"
              aria-pressed={selected}
              className={cn(
                'flex items-start gap-3 rounded-xl border p-3 text-start transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none',
                selected
                  ? 'border-transparent bg-gradient-to-br from-teal-600 to-cyan-700 text-white shadow-md shadow-teal-800/20'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-teal-600 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800',
              )}
              onClick={() => onChange(service.id)}
            >
              <span className={cn('mt-0.5 rounded-lg p-2', selected ? 'bg-white/15' : 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-200')}>
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t(`appointments.modes.${service.mode}`)}</span>
                <span className={cn('block text-xs', selected ? 'text-teal-50' : 'text-slate-500 dark:text-slate-400')}>
                  {contentText(t, service.nameKey, service.name)}{hideDuration ? '' : ` · ${t('common.minutes', { count: service.durationMinutes })}`}
                </span>
              </span>
              <span className="text-sm font-semibold whitespace-nowrap">{servicePriceLabel(t, service, i18n.language)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
