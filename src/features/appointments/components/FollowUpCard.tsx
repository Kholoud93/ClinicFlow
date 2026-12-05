import { Repeat } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DateField } from '../../../components/ui/DateField.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useSetFollowUp } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { FollowUpChange } from '../../../types/front-desk.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, isoDate, parseDateOnly } from '../../../utils/formatDate.ts'

const QUICK = [
  { key: 'week', days: 7 },
  { key: 'twoWeeks', days: 14 },
  { key: 'month', days: 30 },
  { key: 'threeMonths', days: 90 },
] as const

/** When the patient should come back after this visit; the desk then sees them on the dashboard. */
export function FollowUpCard({ appointment, canEdit }: { appointment: Appointment; canEdit: boolean }) {
  const { t, i18n } = useTranslation()
  const save = useSetFollowUp()
  const set = appointment.followUpOn
  const minDate = isoDate(new Date(parseDateOnly(appointment.date).getTime() + 24 * 60 * 60 * 1000))

  function update(change: FollowUpChange) {
    save.mutate(
      { id: appointment.id, change },
      {
        onSuccess: () => toast.success(t('followUps.saved')),
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  const after = (days: number) => isoDate(new Date(parseDateOnly(appointment.date).getTime() + days * 24 * 60 * 60 * 1000))

  return (
    <section className={cn(cardClass, 'space-y-3 p-5')}>
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Repeat className="h-5 w-5 text-teal-600" />
        {t('followUps.cardTitle')}
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {set
          ? appointment.followUpClosedAt
            ? t('followUps.setClosed', { date: formatDate(set, i18n.language) })
            : t('followUps.setOn', { date: formatDate(set, i18n.language) })
          : t('followUps.notSet')}
      </p>
      {canEdit ? (
        <>
          <div className="flex flex-wrap gap-2">
            {QUICK.map((option) => {
              const value = after(option.days)
              return (
                <button
                  key={option.key}
                  type="button"
                  disabled={save.isPending}
                  onClick={() => update({ followUpOn: value })}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-xs font-semibold',
                    set === value
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800',
                  )}
                >
                  {t(`followUps.after.${option.key}`)}
                </button>
              )
            })}
            {set ? (
              <button
                type="button"
                disabled={save.isPending}
                onClick={() => update({ followUpOn: '' })}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t('followUps.clear')}
              </button>
            ) : null}
          </div>
          <label className="flex max-w-xs flex-col gap-1.5 text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-200">{t('followUps.pickDate')}</span>
            <DateField
              aria-label={t('followUps.pickDate')}
              value={set}
              min={minDate}
              onChange={(event) => {
                const value = event.target.value
                if (value && value !== set) update({ followUpOn: value })
              }}
            />
          </label>
        </>
      ) : null}
    </section>
  )
}
