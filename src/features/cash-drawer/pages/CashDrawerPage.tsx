import { CheckCircle2, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCan, useCashClosings, useCloseShift, useCurrentClinic, useOpenShift } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { CashClosing, DrawerMovement } from '../../../types/front-desk.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatMoney, formatTimestamp } from '../../../utils/formatDate.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'
import { closingMessage } from '../whatsapp-text.ts'

const OUT: DrawerMovement['kind'][] = ['refund', 'withdraw']

/** Shortfall in red, extra in amber, exact in green. */
function Difference({ value, language }: { value: number; language: string }) {
  const { t } = useTranslation()
  if (value === 0) return <span className="font-semibold text-emerald-700 dark:text-emerald-300">{t('drawer.exact')}</span>
  return value < 0 ? (
    <span className="font-semibold text-rose-700 dark:text-rose-300">{t('drawer.short', { amount: formatMoney(-value, language) })}</span>
  ) : (
    <span className="font-semibold text-amber-700 dark:text-amber-300">{t('drawer.over', { amount: formatMoney(value, language) })}</span>
  )
}

function ClosedNotice({ closing, ownerPhone }: { closing: CashClosing; ownerPhone: string }) {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic().data
  const link = whatsappLink(ownerPhone, closingMessage(t, i18n.language, clinic?.name ?? '', closing))
  return (
    <section className={cn(cardClass, 'space-y-3 border-emerald-200 p-5 dark:border-emerald-900')}>
      <h2 className="flex items-center gap-2 text-base font-semibold text-emerald-800 dark:text-emerald-200">
        <CheckCircle2 className="h-5 w-5" />
        {t('drawer.closedTitle')}
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {t('drawer.closedSummary', { counted: formatMoney(closing.countedCash, i18n.language) })} <Difference value={closing.difference} language={i18n.language} />
      </p>
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <MessageCircle className="h-4 w-4" />
          {t('drawer.sendToOwner')}
        </a>
      ) : null}
    </section>
  )
}

export function CashDrawerPage() {
  const { t, i18n } = useTranslation()
  const shift = useOpenShift()
  const closings = useCashClosings()
  const close = useCloseShift()
  const canClose = useCan('billing.edit')
  const [counted, setCounted] = useState('')
  const [notes, setNotes] = useState('')
  const [justClosed, setJustClosed] = useState<CashClosing | null>(null)
  const money = (value: number) => formatMoney(value, i18n.language)

  const data = shift.data
  const countedValue = counted.trim() === '' ? null : Number(counted)
  const valid = countedValue !== null && Number.isFinite(countedValue) && countedValue >= 0
  const otherMethods = data ? Object.entries(data.byMethod).filter(([method, value]) => method !== 'cash' && value) : []
  const dollarMethods = data?.byMethodUsd ? Object.entries(data.byMethodUsd).filter(([, value]) => value) : []

  function submit() {
    if (!valid) return
    close.mutate(
      { countedCash: countedValue, notes: notes.trim() || undefined },
      {
        onSuccess: (closing) => {
          setJustClosed(closing)
          setCounted('')
          setNotes('')
          toast.success(t('drawer.closedTitle'))
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <QueryState isLoading={shift.isLoading} isError={shift.isError} error={shift.error} onRetry={() => void shift.refetch()}>
      {data ? (
        <div className="space-y-6">
          <PageHeader title={t('drawer.title')} description={t('drawer.description')} />

          <div className="grid gap-6 xl:grid-cols-3">
            <section className={cn(cardClass, 'space-y-4 p-5 xl:col-span-2')}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">{t('drawer.openShift')}</h2>
                  <p className="text-sm text-slate-500">{t('drawer.since', { time: formatTimestamp(data.from, i18n.language) })}</p>
                </div>
                <div className="text-end">
                  <p className="text-xs text-slate-500">{t('drawer.expectedCash')}</p>
                  <p className="text-3xl font-bold text-slate-900 dark:text-slate-50">{money(data.expectedCash)}</p>
                </div>
              </div>
              {otherMethods.length ? (
                <div className="flex flex-wrap gap-2">
                  {otherMethods.map(([method, value]) => (
                    <span key={method} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {t(`methods.${method}`)}: {money(value)}
                    </span>
                  ))}
                </div>
              ) : null}
              {dollarMethods.length ? (
                <div className="flex flex-wrap gap-2">
                  {dollarMethods.map(([method, value]) => (
                    <span key={method} className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                      {t('drawer.dollars')} · {t(`methods.${method}`)}: {formatMoney(value, i18n.language, 'USD')}
                    </span>
                  ))}
                </div>
              ) : null}
              <p className="text-xs text-slate-500">{t('drawer.otherMethodsHint')}</p>

              {data.movements.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">{t('drawer.noMovements')}</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[...data.movements].reverse().map((item) => {
                    const out = OUT.includes(item.kind)
                    return (
                      <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{item.patientName || '—'}</span>
                          <span className="block text-xs text-slate-500">
                            {t(`drawer.kind.${item.kind}`)} · {t(`methods.${item.method}`)}
                            {item.invoiceNumber ? ` · ${item.invoiceNumber}` : ''} · {formatTimestamp(item.at, i18n.language)}
                          </span>
                        </span>
                        <span className={cn('shrink-0 text-sm font-semibold', out ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300')} dir="ltr">
                          {out ? '−' : '+'}{formatMoney(item.amount, i18n.language, item.currency ?? 'EGP')}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <div className="space-y-6">
              {canClose ? (
                <section className={cn(cardClass, 'space-y-4 p-5')}>
                  <h2 className="text-base font-semibold">{t('drawer.closeTitle')}</h2>
                  <p className="text-sm text-slate-500">{t('drawer.closeHint')}</p>
                  <Input
                    label={t('drawer.countedCash')}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={counted}
                    onChange={(event) => setCounted(event.target.value)}
                  />
                  {valid ? (
                    <p className="text-sm">
                      <Difference value={Math.round((countedValue - data.expectedCash) * 100) / 100} language={i18n.language} />
                    </p>
                  ) : null}
                  <Textarea label={t('common.notes')} value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} placeholder={t('drawer.notesHint')} />
                  <Button className="w-full" disabled={!valid || close.isPending} onClick={submit}>
                    {t('drawer.closeButton')}
                  </Button>
                </section>
              ) : null}
              {justClosed ? <ClosedNotice closing={justClosed} ownerPhone={data.ownerPhone} /> : null}
            </div>
          </div>

          <section className="space-y-3">
            <h2 className="text-base font-semibold">{t('drawer.history')}</h2>
            {(closings.data ?? []).length === 0 ? (
              <p className={cn(cardClass, 'p-5 text-sm text-slate-500')}>{t('drawer.noHistory')}</p>
            ) : (
              <>
                <DataTable>
                  <THead>
                    <tr>
                      <Th>{t('drawer.closedAt')}</Th>
                      <Th>{t('drawer.closedBy')}</Th>
                      <Th>{t('drawer.expectedCash')}</Th>
                      <Th>{t('drawer.countedCash')}</Th>
                      <Th>{t('drawer.difference')}</Th>
                      <Th>{t('common.notes')}</Th>
                    </tr>
                  </THead>
                  <tbody>
                    {(closings.data ?? []).map((item) => (
                      <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                        <Td>{formatTimestamp(item.to, i18n.language)}</Td>
                        <Td>{item.closedByName || '—'}</Td>
                        <Td>{money(item.expectedCash)}</Td>
                        <Td>{money(item.countedCash)}</Td>
                        <Td><Difference value={item.difference} language={i18n.language} /></Td>
                        <Td className="max-w-xs truncate">{item.notes || '—'}</Td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
                <MobileCards>
                  {(closings.data ?? []).map((item) => (
                    <RecordCard
                      key={item.id}
                      title={formatTimestamp(item.to, i18n.language)}
                      meta={(
                        <p>
                          {item.closedByName} · {money(item.countedCash)} · <Difference value={item.difference} language={i18n.language} />
                        </p>
                      )}
                    />
                  ))}
                </MobileCards>
              </>
            )}
          </section>
        </div>
      ) : null}
    </QueryState>
  )
}
