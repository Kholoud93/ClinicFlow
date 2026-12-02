import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import type { UpcomingVisit } from '../../../types/dashboard.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDateTime } from '../../../utils/formatDate.ts'

export function UpcomingAppointments({ visits }: { visits: UpcomingVisit[] }) {
  const { t, i18n } = useTranslation()

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{t('dashboard.upcoming')}</h2>
        <Link to="/app/appointments" className="text-sm font-medium text-teal-700">
          {t('dashboard.viewAll')}
        </Link>
      </div>
      {visits.length === 0 ? (
        <p className="text-sm text-slate-500">{t('dashboard.noUpcoming')}</p>
      ) : (
        <ul className="space-y-3">
          {visits.map((visit) => (
            <li key={visit.id}>
              <Link to={`/app/appointments/${visit.id}`} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                <span>
                  <span className="block text-sm font-medium text-slate-900 dark:text-slate-50">{visit.patientName}</span>
                  <span className="block text-xs text-slate-500">
                    {visit.doctorName} · {formatDateTime(visit.date, visit.time, i18n.language)}
                  </span>
                </span>
                <StatusBadge status={visit.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
