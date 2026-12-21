import { Zap } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useRecordPulses } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { ClinicService } from '../../../types/catalog.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatMoney } from '../../../utils/formatDate.ts'
import { pulseCharge } from '../../../utils/pulses.ts'

/**
 * A laser session's pulses, read off the device: entered by the clinician or the
 * desk, taken from the patient's pulse packages first, the rest billed per pulse.
 */
export function PulsesCard({ appointment, service, left, canEdit }: { appointment: Appointment; service: ClinicService; left: number; canEdit: boolean }) {
  const { t, i18n } = useTranslation()
  const save = useRecordPulses()
  const [value, setValue] = useState(appointment.pulses == null ? '' : String(appointment.pulses))
  const recorded = appointment.pulses != null
  const { extra, amount } = pulseCharge(service, appointment)
  const number = (count: number) => count.toLocaleString(i18n.language)
  const closed = appointment.status === 'cancelled' || appointment.status === 'no-show'

  function submit(pulses: number | null) {
    save.mutate(
      { id: appointment.id, pulses },
      {
        onSuccess: () => toast.success(t('pulses.saved')),
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <section className={cn(cardClass, 'space-y-3 p-5')}>
      <h2 className="flex items-center gap-2 text-base font-semibold"><Zap className="h-4 w-4 text-amber-500" />{t('pulses.title')}</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {t('pulses.balance', { value: number(left) })}
        <span className="text-slate-400"> · </span>
        {t('pulses.price', { price: formatMoney(service.pricePerPulse, i18n.language, service.currency) })}
      </p>
      {recorded ? (
        <dl className="grid gap-1 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-slate-500">{t('pulses.used')}</dt><dd className="font-semibold">{number(appointment.pulses ?? 0)}</dd></div>
          <div><dt className="text-xs text-slate-500">{t('pulses.fromPackage')}</dt><dd className="font-semibold">{number(appointment.pulsesFromPackages)}</dd></div>
          {extra > 0 ? (
            <div><dt className="text-xs text-slate-500">{t('pulses.extra')}</dt><dd className="font-semibold text-amber-700 dark:text-amber-300">{number(extra)} · {formatMoney(amount, i18n.language, service.currency)}</dd></div>
          ) : (
            <div><dt className="text-xs text-slate-500">{t('pulses.extraNone')}</dt><dd className="font-semibold text-emerald-700 dark:text-emerald-300">{t('pulses.allCovered')}</dd></div>
          )}
        </dl>
      ) : null}
      {canEdit && !closed ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            const pulses = Number(value)
            if (value.trim() === '' || !Number.isInteger(pulses) || pulses < 0) {
              toast.error(t('pulses.invalid'))
              return
            }
            submit(pulses)
          }}
        >
          <div className="w-40"><Input label={t('pulses.count')} type="number" min={0} inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value)} /></div>
          <Button type="submit" disabled={save.isPending}>{recorded ? t('pulses.update') : t('pulses.record')}</Button>
          {recorded ? <Button variant="ghost" disabled={save.isPending} onClick={() => { setValue(''); submit(null) }}>{t('pulses.clear')}</Button> : null}
        </form>
      ) : null}
      {!recorded && !closed ? <p className="text-xs text-slate-500">{t('pulses.hint')}</p> : null}
    </section>
  )
}
