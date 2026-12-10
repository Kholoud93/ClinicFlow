import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { useSaveDeposit } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { depositMethods, type Appointment } from '../../../types/appointment.types.ts'
import type { PaymentMethod } from '../../../types/billing.types.ts'
import { formatDate, formatMoney } from '../../../utils/formatDate.ts'

/** The deposit paid to hold this visit, and a way to record or correct it. */
export function DepositLine({ appointment, canEdit }: { appointment: Appointment; canEdit: boolean }) {
  const { t, i18n } = useTranslation()
  const save = useSaveDeposit()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(0)
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const deposit = appointment.deposit
  const start = () => {
    setAmount(deposit?.amount ?? 0)
    setMethod(deposit?.method ?? 'cash')
    setOpen(true)
  }
  const methods: readonly PaymentMethod[] = deposit && !depositMethods.includes(deposit.method as (typeof depositMethods)[number]) ? [...depositMethods, deposit.method] : depositMethods

  if (!deposit && !canEdit) return null
  return (
    <div>
      <span className="block text-xs text-slate-500">{t('deposit.title')}</span>
      {deposit ? (
        <span>
          <span className="font-semibold">{formatMoney(deposit.amount, i18n.language)}</span>
          <span className="ms-2 text-xs text-slate-500">{t(`deposit.methods.${deposit.method}`, { defaultValue: t(`methods.${deposit.method}`) })} · {formatDate(deposit.paidOn, i18n.language)}</span>
        </span>
      ) : (
        <span className="text-slate-500">{t('deposit.none')}</span>
      )}
      {canEdit ? (
        <Button variant="ghost" className="ms-2" onClick={start}>{deposit ? t('deposit.edit') : t('deposit.add')}</Button>
      ) : null}
      <Modal open={open} title={t('deposit.title')} onClose={() => setOpen(false)}>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate(
              { appointmentId: appointment.id, amount, method },
              {
                onSuccess: () => {
                  toast.success(t('deposit.saved'))
                  setOpen(false)
                },
                onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
              },
            )
          }}
        >
          <Input label={t('deposit.amount')} type="number" min={0} value={amount || ''} placeholder="0" onChange={(event) => setAmount(Math.max(0, Number(event.target.value)))} />
          <Select
            label={t('deposit.method')}
            value={method}
            options={methods.map((item) => ({ value: item, label: t(`deposit.methods.${item}`, { defaultValue: t(`methods.${item}`) }) }))}
            onChange={(event) => setMethod(event.target.value as PaymentMethod)}
          />
          <p className="text-xs text-slate-500">{t('deposit.editHint')}</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
