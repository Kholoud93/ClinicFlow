import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from 'date-fns'
import { ar, enUS } from 'date-fns/locale'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button.tsx'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { cn } from '../../../utils/cn.ts'
import { isoDate, todayIso } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'

const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

type AppointmentCalendarProps = {
  appointments: Appointment[]
  patients: Patient[]
  selected: string
  onSelect: (date: string) => void
  /** Book on a day, from today on. Leave it out for people who cannot book. */
  onBook?: (date: string) => void
}

export function AppointmentCalendar({ appointments, patients, selected, onSelect, onBook }: AppointmentCalendarProps) {
  const { t, i18n } = useTranslation()
  const [cursor, setCursor] = useState(() => new Date())
  const locale = i18n.language.startsWith('ar') ? ar : enUS
  const weekStartsOn = locale.options?.weekStartsOn ?? 0
  const orderedDays = [...dayKeys.slice(weekStartsOn), ...dayKeys.slice(0, weekStartsOn)]
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(cursor), { weekStartsOn }),
    end: endOfWeek(endOfMonth(cursor), { weekStartsOn }),
  })
  const monthLabel = new Intl.DateTimeFormat(i18n.language.startsWith('ar') ? 'ar' : 'en', {
    month: 'long',
    year: 'numeric',
  }).format(cursor)
  const today = todayIso()

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <Button variant="secondary" size="sm" onClick={() => setCursor(addMonths(cursor, -1))}>{t('common.previous')}</Button>
        <h2 className="text-base font-semibold">{monthLabel}</h2>
        <Button variant="secondary" size="sm" onClick={() => setCursor(addMonths(cursor, 1))}>{t('common.next')}</Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500">
        {orderedDays.map((day) => (
          <div key={day} className="py-2">{t(`days.${day}`)}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const key = isoDate(day)
          const visits = appointments.filter((item) => item.date === key && item.status !== 'cancelled')
          const booked = visits.length > 0
          const isSelected = selected === key
          const inMonth = day.getMonth() === cursor.getMonth()
          const bookable = Boolean(onBook) && key >= today
          const names = visits.slice(0, 2).map((visit) => findName(patients, visit.patientId)).join(', ')
          return (
            <div
              key={key}
              className={cn(
                'group relative flex min-h-24 flex-col rounded-xl border text-start',
                !booked && !isSelected && 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900',
                booked && !isSelected && 'border-teal-400 bg-teal-100 text-teal-950 dark:border-teal-600 dark:bg-teal-900 dark:text-teal-50',
                isSelected && 'border-teal-700 bg-teal-600 text-white shadow-md shadow-teal-800/20',
                key === today && !isSelected && 'ring-2 ring-teal-500 ring-offset-1 dark:ring-offset-slate-950',
                !inMonth && 'opacity-40',
              )}
            >
              {/* The day itself books a visit on it; a past day, or one seen by someone who cannot book, opens its list. */}
              <button
                type="button"
                onClick={() => (bookable ? onBook?.(key) : onSelect(key))}
                title={bookable ? t('appointments.bookOn') : undefined}
                className="flex flex-1 flex-col rounded-xl p-2 text-start hover:bg-black/5 dark:hover:bg-white/5"
              >
                <span className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold">{day.getDate()}</span>
                  {bookable ? (
                    <span className={cn('flex h-5 w-5 items-center justify-center rounded-full opacity-60 transition group-hover:opacity-100', isSelected ? 'bg-white/20' : 'bg-teal-600/10 text-teal-700 dark:text-teal-200')}>
                      <Plus className="h-3.5 w-3.5" />
                      <span className="sr-only">{t('appointments.bookOn')}</span>
                    </span>
                  ) : null}
                </span>
              </button>
              {booked ? (
                <button
                  type="button"
                  onClick={() => onSelect(key)}
                  className={cn('mx-1 mb-1 flex items-center gap-1 rounded-lg px-1 py-0.5 text-start text-[11px] hover:underline', isSelected ? 'text-teal-50' : 'text-teal-800 dark:text-teal-100')}
                >
                  <span className={cn('shrink-0 rounded-full px-1.5 text-[10px] font-semibold', isSelected ? 'bg-white/20 text-white' : 'bg-teal-600 text-white dark:bg-teal-300 dark:text-teal-950')}>
                    {visits.length}
                  </span>
                  <span className="truncate">{names}</span>
                </button>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
