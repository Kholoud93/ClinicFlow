import { useTranslation } from 'react-i18next'
import { cn } from '../../../utils/cn.ts'
import { formatDate } from '../../../utils/formatDate.ts'

type DateSelectorProps = {
  dates: string[]
  value: string
  onChange: (date: string) => void
}

export function DateSelector({ dates, value, onChange }: DateSelectorProps) {
  const { t, i18n } = useTranslation()

  if (dates.length === 0) {
    return <p className="text-sm text-slate-500">{t('booking.noDays')}</p>
  }

  return (
    <div>
      <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">{t('booking.pickDate')}</p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {dates.map((date) => (
          <button
            key={date}
            type="button"
            className={cn(
              'rounded-xl border px-3 py-2 text-sm whitespace-nowrap',
              value === date
                ? 'border-teal-700 bg-teal-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100',
            )}
            onClick={() => onChange(date)}
          >
            {formatDate(date, i18n.language)}
          </button>
        ))}
      </div>
    </div>
  )
}
