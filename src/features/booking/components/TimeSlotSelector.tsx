import { useTranslation } from 'react-i18next'
import type { DaySlot } from '../../../utils/slots.ts'
import { cn } from '../../../utils/cn.ts'
import { formatTime } from '../../../utils/formatDate.ts'

type TimeSlotSelectorProps = {
  slots: DaySlot[]
  value: string
  onChange: (time: string) => void
}

export function TimeSlotSelector({ slots, value, onChange }: TimeSlotSelectorProps) {
  const { t, i18n } = useTranslation()

  if (slots.length === 0) {
    return <p className="text-sm text-slate-500">{t('booking.noSlots')}</p>
  }

  return (
    <div>
      <p className="mb-3 text-sm font-medium text-slate-700 dark:text-slate-200">{t('booking.pickTime')}</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
        {slots.map((slot) => (
          <button
            key={slot.time}
            type="button"
            disabled={!slot.available}
            className={cn(
              'rounded-xl border px-2 py-2 text-sm font-medium transition duration-200 hover:-translate-y-0.5 disabled:hover:translate-y-0 motion-reduce:transform-none',
              value === slot.time && slot.available && 'border-transparent bg-gradient-to-br from-teal-600 to-cyan-700 text-white shadow-md shadow-teal-800/20',
              slot.available && value !== slot.time && 'border-slate-300 bg-white hover:border-teal-600 dark:border-slate-700 dark:bg-slate-900',
              !slot.available && 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-950',
            )}
            onClick={() => onChange(slot.time)}
          >
            {slot.byArrival ? t('appointments.byArrival') : formatTime(slot.time, i18n.language)}
          </button>
        ))}
      </div>
    </div>
  )
}
