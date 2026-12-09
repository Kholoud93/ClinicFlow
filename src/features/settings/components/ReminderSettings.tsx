import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useSaveReminderSettings } from '../../../hooks/use-clinic.ts'
import type { ClinicReminders } from '../../../types/clinic.types.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { cn } from '../../../utils/cn.ts'

const hourOptions = [2, 6, 12, 24, 48]

/** Whether, and how early, patients are emailed before their appointment, and when it is cancelled. */
export function ReminderSettings({ initial }: { initial: ClinicReminders }) {
  const { t } = useTranslation()
  const save = useSaveReminderSettings()
  const [value, setValue] = useState(initial)
  const hours = hourOptions.includes(value.hoursBefore) ? hourOptions : [...hourOptions, value.hoursBefore].sort((a, b) => a - b)

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('settings.reminders.title')}</h2>
      <p className="mt-1 text-sm text-slate-500">{t('settings.reminders.hint')}</p>
      <form
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(value, {
            onSuccess: () => toast.success(t('settings.reminders.saved')),
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          })
        }}
      >
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-teal-700"
            checked={value.enabled}
            onChange={(event) => setValue({ ...value, enabled: event.target.checked })}
          />
          {t('settings.reminders.enabled')}
        </label>
        <Select
          label={t('settings.reminders.hoursBefore')}
          disabled={!value.enabled}
          value={String(value.hoursBefore)}
          options={hours.map((item) => ({ value: String(item), label: t('settings.reminders.hours', { count: item }) }))}
          onChange={(event) => setValue({ ...value, hoursBefore: Number(event.target.value) })}
        />
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-teal-700"
            checked={value.cancellationEmail}
            onChange={(event) => setValue({ ...value, cancellationEmail: event.target.checked })}
          />
          {t('settings.reminders.cancellationEmail')}
        </label>
        <p className="text-xs text-slate-500">{t('settings.reminders.emailOnly')}</p>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </form>
    </section>
  )
}
