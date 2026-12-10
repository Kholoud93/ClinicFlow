import { BadgePercent } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useSetSpecialDiscount } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { specialDiscountKinds, type Patient, type SpecialDiscount, type SpecialDiscountKind } from '../../../types/patient.types.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { useSpecialDiscountLabel } from '../utils/special-discount.ts'

/** A small badge for lists and the visit page; nothing when there is no discount. */
export function SpecialDiscountBadge({ discount, withNote }: { discount: SpecialDiscount | undefined; withNote?: boolean }) {
  const label = useSpecialDiscountLabel()
  if (!discount?.kind) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800 dark:bg-violet-950 dark:text-violet-200"
        title={discount.note || undefined}
      >
        <BadgePercent className="h-3.5 w-3.5" aria-hidden />
        {label(discount)}
      </span>
      {withNote && discount.note ? <span className="text-xs text-violet-800 dark:text-violet-200">{discount.note}</span> : null}
    </span>
  )
}

/** On the patient's file: everyone sees the discount, only the owner sets it. */
export function SpecialDiscountPanel({ patient, canEdit }: { patient: Patient; canEdit: boolean }) {
  const { t, i18n } = useTranslation()
  const label = useSpecialDiscountLabel()
  const discount = patient.specialDiscount
  const save = useSetSpecialDiscount()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<SpecialDiscountKind>(discount.kind || 'vip')
  const [type, setType] = useState<'percent' | 'fixed'>(discount.type)
  const [value, setValue] = useState(discount.value ? String(discount.value) : '')
  const [note, setNote] = useState(discount.note)

  if (!discount.kind && !canEdit) return null

  function submit(clear = false) {
    save.mutate(
      clear
        ? { patientId: patient.id, kind: '', type: 'percent', value: 0, note: '' }
        : { patientId: patient.id, kind, type, value: Number(value) || 0, note: note.trim() },
      {
        onSuccess: () => {
          toast.success(t('patients.specialDiscount.saved'))
          setOpen(false)
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  const valueNumber = Number(value)
  // A VIP may be marked with no discount; the other kinds need an amount.
  const valid = (kind === 'vip' ? valueNumber >= 0 && note.trim().length > 0 : valueNumber > 0) && (type === 'fixed' || valueNumber <= 100)

  return (
    <section
      className={discount.kind
        ? 'rounded-2xl border border-violet-300 bg-violet-50 p-4 dark:border-violet-900 dark:bg-violet-950/40'
        : 'rounded-2xl border border-dashed border-slate-300 p-4 dark:border-slate-700'}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-3">
          <BadgePercent className={discount.kind ? 'mt-0.5 h-5 w-5 shrink-0 text-violet-700 dark:text-violet-300' : 'mt-0.5 h-5 w-5 shrink-0 text-slate-400'} aria-hidden />
          <div>
            {discount.kind ? (
              <>
                <p className="font-semibold text-slate-900 dark:text-slate-50">{label(discount)}</p>
                <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-200">{t('patients.specialDiscount.reminder')}</p>
                {discount.note ? <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{discount.note}</p> : null}
                {discount.updatedByName ? (
                  <p className="mt-1 text-xs text-slate-500">
                    {t('patients.specialDiscount.setBy', { name: discount.updatedByName, date: formatDate(discount.updatedAt ?? '', i18n.language) })}
                  </p>
                ) : null}
              </>
            ) : (
              <>
                <p className="font-semibold text-slate-700 dark:text-slate-200">{t('patients.specialDiscount.none')}</p>
                <p className="mt-0.5 text-xs text-slate-500">{t('patients.specialDiscount.hint')}</p>
              </>
            )}
          </div>
        </div>
        {canEdit ? (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {discount.kind ? t('patients.specialDiscount.edit') : t('patients.specialDiscount.add')}
          </Button>
        ) : null}
      </div>
      <Modal open={open} title={t('patients.specialDiscount.title')} onClose={() => setOpen(false)}>
        <div className="space-y-4">
          <Select
            label={t('patients.specialDiscount.kind')}
            value={kind}
            options={specialDiscountKinds.map((item) => ({ value: item, label: t(`patients.specialDiscount.kinds.${item}`) }))}
            onChange={(event) => setKind(event.target.value as SpecialDiscountKind)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label={t('patients.specialDiscount.type')}
              value={type}
              options={[
                { value: 'percent', label: t('patients.specialDiscount.percent') },
                { value: 'fixed', label: t('patients.specialDiscount.fixed') },
              ]}
              onChange={(event) => setType(event.target.value as 'percent' | 'fixed')}
            />
            <Input
              label={type === 'percent' ? t('patients.specialDiscount.percentValue') : t('patients.specialDiscount.fixedValue')}
              type="number"
              min={0}
              max={type === 'percent' ? 100 : undefined}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
          <Textarea label={kind === 'vip' ? t('patients.specialDiscount.vipReason') : t('patients.specialDiscount.note')} required={kind === 'vip'} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
          <p className="text-xs text-slate-500">{t('patients.specialDiscount.appliesHint')}</p>
          <div className="flex flex-wrap justify-between gap-2">
            {discount.kind ? (
              <Button variant="ghost" onClick={() => submit(true)} disabled={save.isPending}>{t('patients.specialDiscount.remove')}</Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
              <Button onClick={() => submit()} disabled={!valid || save.isPending}>{t('common.save')}</Button>
            </div>
          </div>
        </div>
      </Modal>
    </section>
  )
}
