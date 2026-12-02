import { useTranslation } from 'react-i18next'
import type { WorkingHours } from '../../types/doctor.types.ts'

const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

type WorkingHoursEditorProps = {
  value: WorkingHours[]
  onChange: (value: WorkingHours[]) => void
}

export function WorkingHoursEditor({ value, onChange }: WorkingHoursEditorProps) {
  const { t } = useTranslation()

  function update(day: WorkingHours['day'], patch: Partial<WorkingHours>) {
    onChange(value.map((item) => (item.day === day ? { ...item, ...patch } : item)))
  }

  return (
    <div className="space-y-2">
      {value.map((item) => (
        <div
          key={item.day}
          className="grid items-center gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] dark:border-slate-800"
        >
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100">
            <input
              type="checkbox"
              checked={item.enabled}
              onChange={(event) => update(item.day, { enabled: event.target.checked })}
            />
            {t(`days.${dayKeys[item.day]}`)}
          </label>
          <label className="text-xs text-slate-500">
            {t('common.start')}
            <input
              type="time"
              value={item.start}
              disabled={!item.enabled}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950"
              onChange={(event) => update(item.day, { start: event.target.value })}
            />
          </label>
          <label className="text-xs text-slate-500">
            {t('common.end')}
            <input
              type="time"
              value={item.end}
              disabled={!item.enabled}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950"
              onChange={(event) => update(item.day, { end: event.target.value })}
            />
          </label>
        </div>
      ))}
    </div>
  )
}
