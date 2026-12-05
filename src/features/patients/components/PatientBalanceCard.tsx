import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useBalanceEntry, useCan, usePatientBalance } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { paymentMethods, type PaymentMethod } from '../../../types/billing.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney, todayIso } from '../../../utils/formatDate.ts'

type Kind = 'deposit' | 'withdraw'

function EntryForm({ patientId, kind, max, onDone }: { patientId: string; kind: Kind; max: number; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const save = useBalanceEntry()
  const [amount, setAmount] = useState(kind === 'withdraw' ? max : 0)
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [date, setDate] = useState(todayIso())
  const [notes, setNotes] = useState('')
  const valid = amount > 0 && (kind === 'deposit' || amount <= max)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid) return
    save.mutate(
      { patientId, kind, values: { amount, method, date, notes } },
      {
        onSuccess: () => {
          toast.success(t(kind === 'deposit' ? 'balance.depositSaved' : 'balance.withdrawSaved'))
          onDone()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      {kind === 'withdraw' ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('balance.withdrawHint', { amount: formatMoney(max, i18n.language) })}</p>
      ) : (
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('balance.depositHint')}</p>
      )}
      <Input
        label={t('common.amount')}
        type="number"
        min={1}
        max={kind === 'withdraw' ? max : undefined}
        value={amount || ''}
        onChange={(event) => setAmount(Number(event.target.value))}
      />
      <Select
        label={t('common.method')}
        options={paymentMethods.map((item) => ({ value: item, label: t(`methods.${item}`) }))}
        value={method}
        onChange={(event) => setMethod(event.target.value as PaymentMethod)}
      />
      <Input label={t('common.date')} type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      <Input label={t('balance.notes')} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={!valid || save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

/** Money the patient has paid ahead, with its history. Shown to billing staff only. */
export function PatientBalanceCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const isBilling = useCan('billing.view')
  const canDeposit = useCan('billing.edit')
  const isFinance = useCan('billing.refund')
  const balance = usePatientBalance(patientId, isBilling)
  const [open, setOpen] = useState<Kind | null>(null)

  if (!isBilling) return null
  const amount = balance.data?.balance ?? 0
  const history = balance.data?.history ?? []

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t('balance.title')}</h2>
          <p className={cn('mt-1 text-2xl font-semibold', amount > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-200')}>
            {formatMoney(amount, i18n.language)}
          </p>
        </div>
        <div className="flex gap-2">
          {isFinance && amount > 0 ? (
            <Button variant="secondary" onClick={() => setOpen('withdraw')}>{t('balance.withdraw')}</Button>
          ) : null}
          {canDeposit ? <Button onClick={() => setOpen('deposit')}>{t('balance.deposit')}</Button> : null}
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">{t('balance.hint')}</p>
      {history.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {history.slice(0, 20).map((item) => {
            const incoming = item.kind === 'deposit' || item.kind === 'refund'
            return (
              <li key={`${item.kind}-${item.id}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="block font-medium">
                    {t(`balance.kinds.${item.kind}`)}
                    {item.invoiceId ? (
                      <>
                        {' · '}
                        <Link className="text-teal-700" to={`/app/billing/${item.invoiceId}`}>{item.invoiceNumber}</Link>
                      </>
                    ) : null}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {formatDate(item.date, i18n.language)}
                    {item.method !== 'balance' ? ` · ${t(`methods.${item.method}`)}` : ''}
                    {item.notes ? ` · ${item.notes}` : ''}
                  </span>
                </span>
                <span className={incoming ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}>
                  {incoming ? '+' : '−'}{formatMoney(item.amount, i18n.language)}
                </span>
              </li>
            )
          })}
        </ul>
      ) : null}
      <Modal open={Boolean(open)} title={open === 'withdraw' ? t('balance.withdrawTitle') : t('balance.depositTitle')} onClose={() => setOpen(null)}>
        {open ? <EntryForm key={open} patientId={patientId} kind={open} max={amount} onDone={() => setOpen(null)} /> : null}
      </Modal>
    </section>
  )
}
