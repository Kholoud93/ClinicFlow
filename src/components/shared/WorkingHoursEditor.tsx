import { TimeField } from '../ui/TimeField.tsx'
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
          className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
        >
          <label className="flex w-28 items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100">
            <input
              type="checkbox"
              checked={item.enabled}
              onChange={(event) => update(item.day, { enabled: event.target.checked })}
            />
            {t(`days.${dayKeys[item.day]}`)}
          </label>
          <label className="flex flex-col text-xs text-slate-500">
            {t('common.start')}
            <TimeField className="mt-1" value={item.start} disabled={!item.enabled} onChange={(value) => update(item.day, { start: value })} />
          </label>
          <label className="flex flex-col text-xs text-slate-500">
            {t('common.end')}
            <TimeField className="mt-1" value={item.end} disabled={!item.enabled} onChange={(value) => update(item.day, { end: value })} />
          </label>
        </div>
      ))}
    </div>
  )
}
