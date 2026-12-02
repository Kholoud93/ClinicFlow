import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from 'date-fns'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button.tsx'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { cn } from '../../../utils/cn.ts'
import { isoDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'

const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

type AppointmentCalendarProps = {
  appointments: Appointment[]
  patients: Patient[]
  selected: string
  onSelect: (date: string) => void
}

export function AppointmentCalendar({ appointments, patients, selected, onSelect }: AppointmentCalendarProps) {
  const { t, i18n } = useTranslation()
  const [cursor, setCursor] = useState(() => new Date())
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 }),
    end: endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 }),
  })
  const monthLabel = new Intl.DateTimeFormat(i18n.language.startsWith('ar') ? 'ar' : 'en', {
    month: 'long',
    year: 'numeric',
  }).format(cursor)

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <Button variant="secondary" size="sm" onClick={() => setCursor(addMonths(cursor, -1))}>{t('common.previous')}</Button>
        <h2 className="text-base font-semibold">{monthLabel}</h2>
        <Button variant="secondary" size="sm" onClick={() => setCursor(addMonths(cursor, 1))}>{t('common.next')}</Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500">
        {dayKeys.map((day) => (
          <div key={day} className="py-2">{t(`days.${day}`)}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const key = isoDate(day)
          const visits = appointments.filter((item) => item.date === key && item.status !== 'cancelled')
          const inMonth = day.getMonth() === cursor.getMonth()
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              className={cn(
                'min-h-20 rounded-xl border p-2 text-start',
                selected === key ? 'border-teal-700 bg-teal-50 dark:bg-teal-950' : 'border-slate-200 dark:border-slate-800',
                !inMonth && 'opacity-40',
              )}
            >
              <span className="text-xs font-semibold">{day.getDate()}</span>
              <span className="mt-1 block truncate text-[11px] text-slate-500">
                {visits.slice(0, 2).map((visit) => findName(patients, visit.patientId)).join(', ')}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
