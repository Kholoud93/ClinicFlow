import { useTranslation } from 'react-i18next'
import { cn } from '../../../utils/cn.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { useNow } from '../../../hooks/use-now.ts'

const DAY = 24 * 60 * 60 * 1000

/** Whole days from `now` to `date`: negative once it has passed. */
function daysUntil(date: string, now: Date) {
  return Math.ceil((new Date(date).getTime() - now.getTime()) / DAY)
}

/** The subscription's end date, red once it has passed and amber in its last 30 days. */
export function SubscriptionEnd({ date }: { date?: string | null }) {
  const { t, i18n } = useTranslation()
  const now = useNow()
  if (!date) return <span className="text-slate-400">—</span>
  const days = daysUntil(date, now)
  return (
    <span className="whitespace-nowrap">
      <span className="font-num">{formatDate(date, i18n.language)}</span>
      {days <= 30 ? (
        <span
          className={cn(
            'ms-2 rounded-full px-2 py-0.5 text-xs font-medium',
            days < 0
              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200'
              : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
          )}
        >
          {days < 0 ? t('admin.ended') : t('admin.daysLeft', { count: days })}
        </span>
      ) : null}
    </span>
  )
}

/** When the clinic last booked anything, e.g. "3 days ago", grey when it has gone quiet. */
export function LastActivity({ date }: { date?: string | null }) {
  const { t } = useTranslation()
  const now = useNow()
  if (!date) return <span className="text-slate-400">{t('admin.noActivity')}</span>
  const days = Math.floor((now.getTime() - new Date(date).getTime()) / DAY)
  return (
    <span className={cn('whitespace-nowrap', days >= 14 ? 'text-slate-400' : '')}>
      {days <= 0 ? t('admin.today') : t('admin.daysAgo', { count: days })}
    </span>
  )
}
