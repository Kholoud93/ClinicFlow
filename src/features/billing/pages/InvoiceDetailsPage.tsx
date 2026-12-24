import { Printer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { DataTable, THead, Td, Th } from '../../../components/ui/Table.tsx'
import {
  useCurrentClinic,
  useInvoice,
  useCan,
  usePatients,
  usePayments,
  useRefundPayment,
  useVoidInvoice,
} from '../../../hooks/use-clinic.ts'
import { useContracts } from '../../../hooks/use-contracts.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { Payment } from '../../../types/billing.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney, todayIso } from '../../../utils/formatDate.ts'
import { amountPaid, invoiceBalance, invoiceStatus, invoiceSubtotal, invoiceTotal, refundable } from '../../../utils/invoice.ts'
import { findName } from '../../../utils/people.ts'
import { useAestheticClinic } from '../../../hooks/use-specialty-tools.ts'
import { InvoiceForm, PaymentForm } from './BillingPage.tsx'

function RefundForm({ payment, max, onDone }: { payment: Payment; max: number; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const refund = useRefundPayment()
  const [amount, setAmount] = useState(max)
  const [paidOn, setPaidOn] = useState(todayIso())
  const [reason, setReason] = useState('')
  const [toBalance, setToBalance] = useState(payment.method === 'balance')
  const valid = amount > 0 && amount <= max && reason.trim().length >= 2

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid) return
        refund.mutate(
          { paymentId: payment.id, values: { amount, paidOn, reason: reason.trim(), ...(toBalance ? { method: 'balance' as const } : {}) } },
          {
            onSuccess: () => {
              toast.success(t('billing.refundSaved'))
              onDone()
            },
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          },
        )
      }}
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {t('billing.refundHint', { amount: formatMoney(max, i18n.language, payment.currency) })}
      </p>
      <Input label={t('common.amount')} type="number" min={1} max={max} value={amount} onChange={(event) => setAmount(Number(event.target.value))} />
      <Input label={t('common.date')} type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
      <Textarea label={t('billing.refundReason')} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={toBalance} onChange={(event) => setToBalance(event.target.checked)} />
        {t('balance.refundToBalance')}
      </label>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={!valid || refund.isPending}>{t('billing.confirmRefund')}</Button>
      </div>
    </form>
  )
}

// A visit's line ends with its date as the server writes it (2026-12-22): show it as a date.
function lineText(text: string, language: string) {
  return text.replace(/(\d{4}-\d{2}-\d{2})$/, (date) => formatDate(date, language))
}

export function InvoiceDetailsPage() {
  const { t, i18n } = useTranslation()
  const { invoiceId = '' } = useParams()
  const invoice = useInvoice(invoiceId)
  const payments = usePayments()
  const patients = usePatients()
  const clinic = useCurrentClinic().data
  const canManage = useCan('billing.refund')
  const canPay = useCan('billing.edit')
  const [paying, setPaying] = useState(false)
  // Aesthetic clinics fix a wrong line or a case's own price here, until the first payment.
  const [editing, setEditing] = useState(false)
  const aesthetic = useAestheticClinic()
  const canEditHere = aesthetic && canPay
  const canClaims = useCan('finance.view')
  const contracts = useContracts()
  const voidInvoice = useVoidInvoice()
  const [refunding, setRefunding] = useState<Payment | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const current = invoice.data
  const allPayments = payments.data ?? []
  const related = allPayments.filter((payment) => payment.invoiceId === current?.id)
  const paid = current ? amountPaid(current.id, allPayments) : 0
  // The booking deposit (less any of it given back), shown apart from what was paid after.
  const depositIds = new Set(related.filter((payment) => payment.fromDeposit).map((payment) => payment.id))
  const depositPaid = related.reduce((sum, payment) => sum + (depositIds.has(payment.id) ? payment.amount : payment.refundOf && depositIds.has(payment.refundOf) ? -payment.amount : 0), 0)

  function confirmCancel() {
    if (!current || reason.trim().length < 2) return
    voidInvoice.mutate(
      { invoiceId: current.id, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(t('billing.voided'))
          setCancelling(false)
          setReason('')
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  const contract = (contracts.data ?? []).find((item) => item.id === current?.contractId)

  return (
    <QueryState isLoading={invoice.isLoading || payments.isLoading || patients.isLoading} isError={invoice.isError} onRetry={() => void invoice.refetch()}>
      {current ? (
        <div className="space-y-6">
          <div className="print:hidden">
            <Breadcrumbs items={[{ label: t('nav.billing'), to: '/app/billing' }, { label: current.number }]} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div>
              <h1 className="text-2xl font-semibold">{current.number}</h1>
              <p className="mt-1 text-sm text-slate-500">{findName(patients.data, current.patientId)}</p>
              {current.appointmentId ? (
                <Link className="mt-1 inline-block text-sm font-medium text-teal-700" to={`/app/appointments/${current.appointmentId}`}>{t('billing.forSession')}</Link>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={invoiceStatus(current, allPayments)} />
              {canPay && !current.voided && invoiceBalance(current, allPayments) > 0 ? (
                <Button onClick={() => setPaying(true)}>{t('billing.addPayment')}</Button>
              ) : null}
              {canEditHere && !current.voided && paid <= 0 ? (
                <Button variant="secondary" onClick={() => setEditing(true)}>{t('billing.editInvoice')}</Button>
              ) : null}
              {canManage && !current.voided ? (
                <Button variant="secondary" onClick={() => setCancelling(true)}>{t('billing.void')}</Button>
              ) : null}
              <Button onClick={() => window.print()} disabled={current.voided}>
                <Printer className="size-4" aria-hidden />
                {t('billing.printReceipt')}
              </Button>
            </div>
          </div>

          {current.voided ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 print:hidden dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
              {t('billing.voidedBanner')} {current.voidReason}
            </div>
          ) : null}

          {current.contractId && current.claim ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900 print:hidden dark:border-sky-900 dark:bg-sky-950 dark:text-sky-100">
              <span className="font-semibold"><bdi>{contract?.name ?? t('contracts.title')}</bdi></span>
              <span>{t('contracts.coverage', { percent: current.coveragePercent ?? 0 })}</span>
              {current.approvalNumber ? <span>{t('contracts.approvalNumber')}: <span dir="ltr">{current.approvalNumber}</span></span> : null}
              <span>{t('contracts.claimStatus')}: {t(`contracts.claimStatuses.${current.claim.status}`)}</span>
              {current.claim.status === 'rejected' ? <span>{t('contracts.rejectedNote', { amount: formatMoney(current.claim.rejectedAmount, i18n.language, current.currency) })} <bdi>{current.claim.note}</bdi></span> : null}
              {canClaims ? <Link className="font-medium text-teal-700 dark:text-teal-300" to={`/app/contracts?tab=claims&contractId=${current.contractId}`}>{t('contracts.openClaims')}</Link> : null}
            </div>
          ) : null}

          {/* The printable receipt. Everything outside it is hidden when printing. */}
          <article id="printable-invoice" className={cn(cardClass, 'space-y-5 p-5 sm:p-6 print:border-0 print:shadow-none')}>
            <header className="hidden border-b border-slate-300 pb-4 print:flex print:items-start print:justify-between">
              <div>
                <h2 className="text-xl font-semibold">{clinic?.name}</h2>
                <p className="text-sm">{[clinic?.address, clinic?.city].filter(Boolean).join(', ')}</p>
                <p className="text-sm"><span dir="ltr">{clinic?.phone}</span></p>
              </div>
              <div className="text-end text-sm">
                <p className="text-base font-semibold">{t('billing.receipt')}</p>
                <p className="font-mono">{current.number}</p>
                <p>{t('common.patient')}: {findName(patients.data, current.patientId)}</p>
              </div>
            </header>
            <div className="grid gap-4 sm:grid-cols-4">
              <p><span className="block text-xs text-slate-500">{t('billing.issued')}</span>{formatDate(current.issuedOn, i18n.language)}</p>
              <p><span className="block text-xs text-slate-500">{t('common.due')}</span>{formatDate(current.dueOn, i18n.language)}</p>
              <p><span className="block text-xs text-slate-500">{t('common.total')}</span>{formatMoney(invoiceTotal(current), i18n.language, current.currency)}</p>
              <p><span className="block text-xs text-slate-500">{t('common.balance')}</span>{formatMoney(invoiceBalance(current, allPayments), i18n.language, current.currency)}</p>
            </div>
            <section>
              <h2 className="mb-3 text-base font-semibold">{t('billing.items')}</h2>
              <DataTable>
                <THead><tr><Th>{t('common.description')}</Th><Th>{t('billing.quantity')}</Th><Th>{t('billing.unitPrice')}</Th><Th>{t('common.total')}</Th></tr></THead>
                <tbody>
                  {current.items.map((item, index) => (
                    <tr key={`${item.description}-${index}`} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                      <Td>{lineText(contentText(t, item.descriptionKey, item.description), i18n.language)}</Td>
                      <Td>{item.quantity}</Td>
                      <Td>{formatMoney(item.unitPrice, i18n.language, current.currency)}</Td>
                      <Td>{formatMoney(item.quantity * item.unitPrice, i18n.language, current.currency)}</Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <ul className="space-y-2 md:hidden print:hidden">
                {current.items.map((item, index) => (
                  <li key={`${item.description}-mobile-${index}`} className="flex items-center justify-between gap-3 text-sm">
                    <span>{lineText(contentText(t, item.descriptionKey, item.description), i18n.language)}</span>
                    <span>{formatMoney(item.quantity * item.unitPrice, i18n.language, current.currency)}</span>
                  </li>
                ))}
              </ul>
              <dl className="ms-auto mt-4 max-w-xs space-y-1 text-sm">
                <div className="flex justify-between gap-4"><dt>{t('billing.subtotal')}</dt><dd>{formatMoney(invoiceSubtotal(current), i18n.language, current.currency)}</dd></div>
                {current.discount > 0 ? (
                  <div className="flex justify-between gap-4 text-emerald-700"><dt>{t('billing.discount')}</dt><dd>-{formatMoney(current.discount, i18n.language, current.currency)}</dd></div>
                ) : null}
                <div className="flex justify-between gap-4 font-semibold"><dt>{t('common.total')}</dt><dd>{formatMoney(invoiceTotal(current), i18n.language, current.currency)}</dd></div>
                {current.contractId ? (
                  <>
                    <div className="flex justify-between gap-4"><dt><bdi>{t('contracts.share', { name: contract?.name ?? t('contracts.title') })}</bdi></dt><dd>-{formatMoney(current.contractShare ?? 0, i18n.language, current.currency)}</dd></div>
                    <div className="flex justify-between gap-4 font-semibold"><dt>{t('contracts.patientShare')}</dt><dd>{formatMoney(invoiceTotal(current) - (current.contractShare ?? 0), i18n.language, current.currency)}</dd></div>
                  </>
                ) : null}
                {depositPaid > 0 ? (
                  <>
                    <div className="flex justify-between gap-4"><dt>{t('deposit.title')}</dt><dd>{formatMoney(depositPaid, i18n.language, current.currency)}</dd></div>
                    <div className="flex justify-between gap-4"><dt>{t('deposit.paidAfter')}</dt><dd>{formatMoney(paid - depositPaid, i18n.language, current.currency)}</dd></div>
                  </>
                ) : null}
                <div className={depositPaid > 0 ? 'flex justify-between gap-4 font-semibold' : 'flex justify-between gap-4'}><dt>{depositPaid > 0 ? t('deposit.paidTotal') : t('billing.paid')}</dt><dd>{formatMoney(paid, i18n.language, current.currency)}</dd></div>
                <div className="flex justify-between gap-4 font-semibold"><dt>{t('common.balance')}</dt><dd>{formatMoney(invoiceBalance(current, allPayments), i18n.language, current.currency)}</dd></div>
              </dl>
            </section>
            <section>
              <h2 className="mb-3 text-base font-semibold">{t('billing.payments')}</h2>
              {related.length === 0 ? <p className="text-sm text-slate-500">{t('billing.noPaymentsYet')}</p> : (
                <ul className="space-y-2 text-sm">
                  {related.map((payment) => {
                    const left = payment.kind === 'payment' ? refundable(payment, allPayments) : 0
                    return (
                      <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3">
                        <span>
                          {formatDate(payment.paidOn, i18n.language)} · {payment.fromDeposit ? t('deposit.fromDeposit') : t(`methods.${payment.method}`)}
                          {payment.kind === 'refund' ? (
                            <span className="ms-2 text-rose-600">{t('billing.refund')}{payment.notes ? ` · ${payment.notes}` : ''}</span>
                          ) : null}
                        </span>
                        <span className="flex items-center gap-3">
                          <span className={payment.kind === 'refund' ? 'text-rose-600' : undefined}>
                            {formatMoney(payment.kind === 'refund' ? -payment.amount : payment.amount, i18n.language, current.currency)}
                          </span>
                          {canManage && left > 0 && payment.method !== 'contract' ? (
                            <Button variant="ghost" className="print:hidden" onClick={() => setRefunding(payment)}>{t('billing.refundAction')}</Button>
                          ) : null}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </article>

          <Modal open={Boolean(refunding)} title={t('billing.refundTitle')} onClose={() => setRefunding(null)}>
            {refunding ? <RefundForm key={refunding.id} payment={refunding} max={refundable(refunding, allPayments)} onDone={() => setRefunding(null)} /> : null}
          </Modal>
          <Modal open={cancelling} title={t('billing.void')} onClose={() => setCancelling(false)}>
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">{paid > 0 ? t('billing.voidNeedsRefund') : t('billing.voidHint')}</p>
              <Textarea label={t('billing.voidReason')} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setCancelling(false)}>{t('common.back')}</Button>
                <Button variant="danger" onClick={confirmCancel} disabled={voidInvoice.isPending || paid > 0 || reason.trim().length < 2}>
                  {t('billing.confirmVoid')}
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      ) : (
        <EmptyState title={t('billing.notFound')} description={t('billing.notFoundDescription')} />
      )}
      <Modal open={paying} title={t('billing.addPayment')} onClose={() => setPaying(false)}>
        {paying && current ? <PaymentForm invoiceId={current.id} onDone={() => setPaying(false)} /> : null}
      </Modal>
      <Modal wide open={editing} title={t('billing.editInvoice')} onClose={() => setEditing(false)}>
        {editing && current ? <InvoiceForm key={current.id} invoice={current} onDone={() => setEditing(false)} /> : null}
      </Modal>
    </QueryState>
  )
}
