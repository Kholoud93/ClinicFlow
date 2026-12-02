import { useTranslation } from 'react-i18next'
import { cardClass } from '../../../components/ui/styles.ts'
import type { Activity } from '../../../types/common.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDateTime } from '../../../utils/formatDate.ts'

export function RecentActivity({ activities }: { activities: Activity[] }) {
  const { t, i18n } = useTranslation()

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-50">{t('dashboard.activity')}</h2>
      {activities.length === 0 ? (
        <p className="text-sm text-slate-500">{t('dashboard.noActivity')}</p>
      ) : (
        <ul className="space-y-3">
          {activities.map((activity) => (
            <li key={activity.id} className="rounded-xl px-2 py-2">
              <p className="text-sm text-slate-800 dark:text-slate-100">{t(activity.messageKey, { name: activity.name })}</p>
              <p className="text-xs text-slate-500">
                {formatDateTime(activity.createdAt.slice(0, 10), activity.createdAt.slice(11, 16), i18n.language)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
