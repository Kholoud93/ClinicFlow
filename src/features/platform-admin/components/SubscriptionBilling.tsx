import { Pencil, Trash2, Wallet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { useCollectPayment, useRemovePayment, useRenewClinic, useUpdatePayment } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { paymentMethods, type PaymentMethod, type PlatformClinicDetails, type PlatformPayment, type SubscriptionDiscount } from '../../../types/platform.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney, todayIso } from '../../../utils/formatDate.ts'
import { SubscriptionEnd } from './SubscriptionEnd.tsx'

const toNumber = (value: string) => (value.trim() === '' ? undefined : Number(value))

/** Cash, InstaPay, Vodafone Cash or bank transfer. */
function MethodSelect({ value, onChange }: { value: PaymentMethod; onChange: (value: PaymentMethod) => void }) {
  const { t } = useTranslation()
  return (
    <Select
      label={t('admin.method.label')}
      options={paymentMethods.map((method) => ({ value: method, label: t(`admin.method.${method}`) }))}
      value={value}
      onChange={(event) => onChange(event.target.value as PaymentMethod)}
    />
  )
}

/** "10% off the first year", "4,500 for the first year" … or nothing when there is no discount. */
export function DiscountLabel({ discount, plan }: { discount: SubscriptionDiscount; plan: string }) {
  const { t, i18n } = useTranslation()
  if (discount.mode === 'none') return null
  const cycle = plan === 'monthly' ? 'monthly' : 'yearly'
  return (
    <Badge tone="info">
      {t(`admin.discount.short.${discount.mode}.${cycle}`, { percent: discount.percent, price: formatMoney(discount.firstPrice, i18n.language) })}
    </Badge>
  )
}

/** Records money a clinic paid towards what it owes. */
export function CollectDialog({ clinicId, clinicName, outstanding, open, onClose }: { clinicId: string; clinicName: string; outstanding: number; open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const collect = useCollectPayment()
  const [amount, setAmount] = useState(outstanding > 0 ? String(outstanding) : '')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [paidAt, setPaidAt] = useState(todayIso())
  const [note, setNote] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    collect.mutate(
      { id: clinicId, amount: Number(amount), method, paidAt, note: note.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(t('admin.collect.saved'))
          onClose()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('admin.actionFailed'))),
      },
    )
  }

  return (
    <Modal open={open} title={t('admin.collect.title', { name: clinicName })} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        {outstanding > 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('admin.collect.owes', { amount: formatMoney(outstanding, i18n.language) })}</p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={t('admin.collect.amount')} type="number" min={0.01} step="any" required value={amount} onChange={(event) => setAmount(event.target.value)} />
          <Input label={t('admin.paidOn')} type="date" required value={paidAt} onChange={(event) => setPaidAt(event.target.value)} />
          <MethodSelect value={method} onChange={setMethod} />
        </div>
        <Input label={t('admin.paymentNote')} placeholder={t('admin.collect.notePlaceholder')} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={collect.isPending || !(Number(amount) > 0)}>{t('admin.collect.confirm')}</Button>
        </div>
      </form>
    </Modal>
  )
}

/** Corrects a payment or renewal entered by mistake. */
function EditPaymentDialog({ clinicId, payment, onClose }: { clinicId: string; payment: PlatformPayment; onClose: () => void }) {
  const { t } = useTranslation()
  const update = useUpdatePayment()
  const renewal = payment.kind === 'renewal'
  const [amountDue, setAmountDue] = useState(String(payment.amountDue))
  const [amount, setAmount] = useState(String(payment.amount))
  const [paidAt, setPaidAt] = useState(payment.paidAt.slice(0, 10))
  const [periodEndsAt, setPeriodEndsAt] = useState(payment.periodEndsAt?.slice(0, 10) ?? '')
  const [note, setNote] = useState(payment.note)
  const [method, setMethod] = useState<PaymentMethod>(payment.method || 'cash')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    update.mutate(
      {
        id: clinicId,
        paymentId: payment.id,
        amount: Number(amount),
        method,
        paidAt,
        note: note.trim(),
        ...(renewal ? { amountDue: Number(amountDue), ...(periodEndsAt ? { periodEndsAt } : {}) } : {}),
      },
      {
        onSuccess: () => {
          toast.success(t('admin.payment.saved'))
          onClose()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('admin.actionFailed'))),
      },
    )
  }

  return (
    <Modal open title={t(renewal ? 'admin.payment.editRenewal' : 'admin.payment.editCollection')} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-2">
          {renewal ? <Input label={t('admin.renewForm.amountDue')} type="number" min={0} step="any" required value={amountDue} onChange={(event) => setAmountDue(event.target.value)} /> : null}
          <Input label={t('admin.paidAmount')} type="number" min={0} step="any" required value={amount} onChange={(event) => setAmount(event.target.value)} />
          <Input label={t('admin.paidOn')} type="date" required value={paidAt} onChange={(event) => setPaidAt(event.target.value)} />
          {renewal ? <Input label={t('admin.payment.coversUntil')} type="date" value={periodEndsAt} onChange={(event) => setPeriodEndsAt(event.target.value)} /> : null}
          <MethodSelect value={method} onChange={setMethod} />
        </div>
        <Input label={t('admin.paymentNote')} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
        {renewal ? <p className="text-xs text-slate-500">{t('admin.payment.endHint')}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={update.isPending}>{t('common.save')}</Button>
        </div>
      </form>
    </Modal>
  )
}

function RenewForm({ details, onDone }: { details: PlatformClinicDetails; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const renew = useRenewClinic()
  const clinic = details.clinic
  const [amountDue, setAmountDue] = useState(String(details.nextPrice))
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [paidAt, setPaidAt] = useState(todayIso())
  const [note, setNote] = useState('')
  const due = toNumber(amountDue) ?? details.nextPrice
  const paid = toNumber(amount) ?? due
  const left = Math.max(due - paid, 0)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    renew.mutate(
      { id: clinic.id, amountDue: due, amount: paid, method, paidAt: paidAt || undefined, note: note.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(t('admin.renewed'))
          onDone()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('admin.actionFailed'))),
      },
    )
  }

  return (
    <form className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Input label={t('admin.renewForm.amountDue')} type="number" min={0} step="any" value={amountDue} onChange={(event) => setAmountDue(event.target.value)} />
        <Input label={t('admin.renewForm.paidNow')} type="number" min={0} step="any" placeholder={String(due)} value={amount} onChange={(event) => setAmount(event.target.value)} />
        <MethodSelect value={method} onChange={setMethod} />
        <Input label={t('admin.paidOn')} type="date" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} />
        <Input label={t('admin.paymentNote')} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
      <p className="text-xs text-slate-500">
        {details.nextPrice !== clinic.annualFee ? `${t('admin.renewForm.discounted', { fee: formatMoney(clinic.annualFee, i18n.language), price: formatMoney(details.nextPrice, i18n.language) })} ` : ''}
        {t(`admin.renewHint.${clinic.plan === 'monthly' ? 'monthly' : 'yearly'}`)}
      </p>
      {left > 0 ? <p className="text-sm font-medium text-amber-700 dark:text-amber-300">{t('admin.renewForm.remaining', { amount: formatMoney(left, i18n.language) })}</p> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={renew.isPending}>{t('admin.confirmRenew')}</Button>
      </div>
    </form>
  )
}

/** The subscription card on a clinic's page: price and discount, balance, renewals, collections and their corrections. */
export function SubscriptionPanel({ details }: { details: PlatformClinicDetails }) {
  const { t, i18n } = useTranslation()
  const remove = useRemovePayment()
  const clinic = details.clinic
  const [renewing, setRenewing] = useState(false)
  const [collecting, setCollecting] = useState(false)
  const [editing, setEditing] = useState<PlatformPayment | null>(null)
  const [deleting, setDeleting] = useState<PlatformPayment | null>(null)
  const { balance } = details
  const lang = i18n.language

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t('admin.subscriptionTitle')}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            {t(`plans.${clinic.plan}`)} · {t(`admin.feePer.${clinic.plan}`, { fee: formatMoney(clinic.annualFee, lang) })}
            <DiscountLabel discount={details.discount} plan={clinic.plan} />
          </p>
          <p className="mt-1 text-sm">{t('admin.subscriptionEnd')}: <SubscriptionEnd date={clinic.subscriptionEndsAt} /></p>
          <p className="mt-1 text-sm text-slate-500">{t('admin.nextRenewal', { price: formatMoney(details.nextPrice, lang) })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setCollecting(true)}>
            <Wallet className="size-4" aria-hidden />
            {t('admin.collect.button')}
          </Button>
          <Button onClick={() => setRenewing((open) => !open)} aria-expanded={renewing}>{t('admin.renew')}</Button>
        </div>
      </div>

      <dl className="grid gap-3 sm:grid-cols-3">
        {([
          ['due', balance.due],
          ['paid', balance.paid],
          ['outstanding', balance.outstanding],
        ] as const).map(([key, value]) => (
          <div
            key={key}
            className={cn(
              'rounded-xl border p-3',
              key === 'outstanding' && value > 0 ? 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40' : 'border-slate-200 dark:border-slate-700',
            )}
          >
            <dt className="text-xs text-slate-500">{t(`admin.balance.${key}`)}</dt>
            <dd className={cn('mt-1 font-num text-xl font-semibold', key === 'outstanding' && value > 0 && 'text-amber-800 dark:text-amber-200')}>{formatMoney(value, lang)}</dd>
          </div>
        ))}
      </dl>
      {balance.credit > 0 ? <p className="text-sm text-emerald-700 dark:text-emerald-300">{t('admin.balance.credit', { amount: formatMoney(balance.credit, lang) })}</p> : null}

      {renewing ? <RenewForm key={details.nextPrice} details={details} onDone={() => setRenewing(false)} /> : null}

      <div>
        <h3 className="mb-2 text-sm font-semibold">{t('admin.paymentsTitle')}</h3>
        {details.payments.length === 0 ? (
          <p className="text-sm text-slate-500">{t('admin.paymentsEmpty')}</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {details.payments.map((payment) => {
              const renewal = payment.kind === 'renewal'
              const short = renewal && payment.amount < payment.amountDue
              return (
                <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge tone={renewal ? 'info' : 'success'}>{t(`admin.payment.kind.${payment.kind}`)}</Badge>
                      <span className="font-num font-semibold">{formatMoney(payment.amount, lang)}</span>
                      {renewal && payment.amountDue !== payment.amount ? (
                        <span className={cn('text-xs', short ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500')}>
                          {t('admin.payment.ofDue', { amount: formatMoney(payment.amountDue, lang) })}
                        </span>
                      ) : null}
                      <span className="text-slate-500">{formatDate(payment.paidAt, lang)}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {[
                        renewal && payment.periodEndsAt ? t('admin.coversUntil', { date: formatDate(payment.periodEndsAt, lang) }) : '',
                        payment.method ? t(`admin.method.${payment.method}`) : '',
                        payment.note,
                        payment.recordedBy,
                      ].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="inline-flex gap-1">
                    <Button variant="ghost" size="icon" aria-label={t('common.edit')} onClick={() => setEditing(payment)}>
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={t('common.delete')} onClick={() => setDeleting(payment)}>
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {collecting ? <CollectDialog open clinicId={clinic.id} clinicName={clinic.name} outstanding={balance.outstanding} onClose={() => setCollecting(false)} /> : null}
      {editing ? <EditPaymentDialog clinicId={clinic.id} payment={editing} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={deleting !== null}
        title={t('admin.payment.deleteTitle')}
        message={t(deleting?.kind === 'collection' ? 'admin.payment.deleteCollection' : 'admin.payment.deleteRenewal')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(
            { id: clinic.id, paymentId: deleting.id },
            {
              onSuccess: () => toast.success(t('admin.payment.deleted')),
              onError: (error) => toast.error(getApiErrorMessage(error, t('admin.actionFailed'))),
            },
          )
          setDeleting(null)
        }}
      />
    </section>
  )
}
