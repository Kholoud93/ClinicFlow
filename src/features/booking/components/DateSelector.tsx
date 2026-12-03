import { format } from 'date-fns'
import { ar, enUS } from 'date-fns/locale'
import { useTranslation } from 'react-i18next'
import { cn } from '../../../utils/cn.ts'
import { parseDateOnly } from '../../../utils/formatDate.ts'

type DateSelectorProps = {
  dates: string[]
  value: string
  onChange: (date: string) => void
}

export function DateSelector({ dates, value, onChange }: DateSelectorProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language.startsWith('ar') ? ar : enUS

  if (dates.length === 0) {
    return <p className="text-sm text-slate-500">{t('booking.noDays')}</p>
  }

  return (
    <div>
      <p className="mb-3 text-sm font-medium text-slate-700 dark:text-slate-200">{t('booking.pickDate')}</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
        {dates.map((date) => {
          const day = parseDateOnly(date)
          const selected = value === date
          return (
            <button
              key={date}
              type="button"
              aria-pressed={selected}
              className={cn(
                'flex flex-col items-center rounded-xl border px-2 py-2.5 text-center transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none',
                selected
                  ? 'border-transparent bg-gradient-to-br from-teal-600 to-cyan-700 text-white shadow-md shadow-teal-800/20'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-teal-600 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800',
              )}
              onClick={() => onChange(date)}
            >
              <span className={cn('text-xs', selected ? 'text-teal-50' : 'text-slate-500 dark:text-slate-400')}>
                {format(day, 'EEEE', { locale })}
              </span>
              <span className="text-xl font-semibold leading-7">{format(day, 'd', { locale })}</span>
              <span className={cn('text-xs', selected ? 'text-teal-50' : 'text-slate-500 dark:text-slate-400')}>
                {format(day, 'MMMM', { locale })}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
