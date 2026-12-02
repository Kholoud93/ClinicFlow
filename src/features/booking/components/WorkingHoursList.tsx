import { useTranslation } from 'react-i18next'
import type { WorkingHours } from '../../../types/doctor.types.ts'
import { formatTime } from '../../../utils/formatDate.ts'

const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

export function WorkingHoursList({ hours }: { hours: WorkingHours[] }) {
  const { t, i18n } = useTranslation()

  return (
    <ul className="space-y-2">
      {hours.map((item) => (
        <li key={item.day} className="flex items-center justify-between gap-3 text-sm">
          <span className="text-slate-600 dark:text-slate-300">{t(`days.${dayKeys[item.day]}`)}</span>
          <span className="font-medium text-slate-900 dark:text-slate-50">
            {item.enabled
              ? `${formatTime(item.start, i18n.language)} – ${formatTime(item.end, i18n.language)}`
              : t('booking.closedDay')}
          </span>
        </li>
      ))}
    </ul>
  )
}
