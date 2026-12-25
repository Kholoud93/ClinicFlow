import { Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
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
  // Pulses are entered in their own window, checked before they are saved.
  const [entering, setEntering] = useState(false)
  const [clearing, setClearing] = useState(false)
  // The session's invoice card asks for the pulses first and opens this window.
  useEffect(() => {
    if (!canEdit || closed) return undefined
    const open = () => setEntering(true)
    window.addEventListener('open-pulses', open)
    return () => window.removeEventListener('open-pulses', open)
  }, [canEdit, closed])
  const typed = Number(value)
  const typedValid = value.trim() !== '' && Number.isInteger(typed) && typed >= 0
  // What the typed count takes from the packages and what is billed, before saving.
  const coverable = left + (recorded ? appointment.pulsesFromPackages : 0)
  const previewFromPackage = typedValid ? Math.min(typed, coverable) : 0
  const previewExtra = typedValid ? typed - previewFromPackage : 0

  function submit(pulses: number | null) {
    save.mutate(
      { id: appointment.id, pulses },
      {
        onSuccess: () => {
          toast.success(t('pulses.saved'))
          setEntering(false)
          setClearing(false)
        },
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
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setEntering(true)}>{recorded ? t('pulses.update') : t('pulses.record')}</Button>
          {recorded ? <Button variant="ghost" disabled={save.isPending} onClick={() => setClearing(true)}>{t('pulses.clear')}</Button> : null}
        </div>
      ) : null}
      {!recorded && !closed ? <p className="text-xs text-slate-500">{t('pulses.hint')}</p> : null}
      <Modal open={entering} title={recorded ? t('pulses.update') : t('pulses.record')} onClose={() => setEntering(false)}>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!typedValid) {
              toast.error(t('pulses.invalid'))
              return
            }
            submit(typed)
          }}
        >
          <Input label={t('pulses.count')} type="number" min={0} inputMode="numeric" autoFocus value={value} onChange={(event) => setValue(event.target.value)} />
          {typedValid ? (
            <dl className="grid gap-2 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-2 dark:bg-slate-900">
              <div><dt className="text-xs text-slate-500">{t('pulses.fromPackage')}</dt><dd className="font-semibold">{number(previewFromPackage)}</dd></div>
              <div>
                <dt className="text-xs text-slate-500">{t('pulses.extra')}</dt>
                <dd className="font-semibold">{previewExtra > 0 ? `${number(previewExtra)} · ${formatMoney(service.price + previewExtra * service.pricePerPulse, i18n.language, service.currency)}` : t('pulses.allCovered')}</dd>
              </div>
            </dl>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEntering(false)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={save.isPending || !typedValid}>{t('pulses.confirmSave', { count: typedValid ? typed : 0 })}</Button>
          </div>
        </form>
      </Modal>
      <Modal open={clearing} title={t('pulses.clear')} onClose={() => setClearing(false)}>
        <p className="text-sm">{t('pulses.clearConfirm')}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setClearing(false)}>{t('common.back')}</Button>
          <Button variant="danger" disabled={save.isPending} onClick={() => { setValue(''); submit(null) }}>{t('pulses.clear')}</Button>
        </div>
      </Modal>
    </section>
  )
}
