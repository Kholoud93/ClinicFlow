import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { StatCard } from '../../../components/common/StatCard.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useUsdLedger } from '../../../hooks/use-clinic.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney, todayIso } from '../../../utils/formatDate.ts'

function monthRange(month: string) {
  const [year, index] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }
}

/** The clinic's dollar invoices and payments for a month, apart from pounds. */
export function UsdAccountsPage() {
  const { t, i18n } = useTranslation()
  const [month, setMonth] = useState(todayIso().slice(0, 7))
  const { from, to } = monthRange(month)
  const ledger = useUsdLedger(from, to)
  const dollars = (value: number) => formatMoney(value, i18n.language, 'USD')
  const date = (value: string) => (value ? formatDate(value, i18n.language) : '—')
  const data = ledger.data

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('usdAccounts.title')}
        actions={<Input label={t('finance.month')} type="month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />}
      />
      <QueryState isLoading={ledger.isLoading} isError={ledger.isError} onRetry={() => void ledger.refetch()}>
        {data ? (
          <>
            <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard tone="emerald" label={t('usdAccounts.invoiced')} value={dollars(data.totals.invoiced)} />
              <StatCard tone="sky" label={t('usdAccounts.collected')} value={dollars(data.totals.collected)} />
              <StatCard tone="amber" label={t('usdAccounts.due')} value={dollars(data.totals.due)} />
              <StatCard tone="violet" label={t('usdAccounts.count')} value={String(data.totals.invoices)} />
            </div>
            {data.invoices.length === 0 && data.payments.length === 0 ? (
              <EmptyState title={t('common.emptyTitle')} description={t('usdAccounts.empty')} />
            ) : (
              <>
                {Object.keys(data.byMethod).length > 0 ? (
                  <section className={cn(cardClass, 'p-5')}>
                    <h2 className="mb-3 text-base font-semibold">{t('usdAccounts.byMethod')}</h2>
                    <dl className="space-y-2 text-sm">
                      {Object.entries(data.byMethod).map(([method, amount]) => (
                        <div key={method} className="flex justify-between gap-4">
                          <dt>{t(`methods.${method}`)}</dt>
                          <dd className="font-semibold">{dollars(amount)}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ) : null}

                <section className="space-y-3">
                  <h2 className="text-base font-semibold">{t('usdAccounts.invoices')}</h2>
                  {data.invoices.length === 0 ? (
                    <EmptyState title={t('common.emptyTitle')} description={t('usdAccounts.empty')} />
                  ) : (
                    <>
                      <DataTable>
                        <THead>
                          <tr>
                            <Th>{t('common.date')}</Th>
                            <Th>{t('finance.invoice')}</Th>
                            <Th>{t('finance.patient')}</Th>
                            <Th>{t('usdAccounts.doctor')}</Th>
                            <Th>{t('usdAccounts.session')}</Th>
                            <Th>{t('common.amount')}</Th>
                            <Th>{t('usdAccounts.paid')}</Th>
                            <Th>{t('usdAccounts.due')}</Th>
                          </tr>
                        </THead>
                        <tbody>
                          {data.invoices.map((row) => (
                            <tr key={row.invoiceId} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                              <Td>{date(row.issuedOn)}</Td>
                              <Td><Link className="text-teal-700 dark:text-teal-300" to={`/app/billing/${row.invoiceId}`}>{row.number}</Link></Td>
                              <Td><Link className="hover:underline" to={`/app/patients/${row.patientId}`}>{row.patientName}</Link></Td>
                              <Td>{row.doctorName || '—'}</Td>
                              <Td>
                                {row.description}
                                <span className="block text-xs text-slate-500">
                                  {[row.sessionDate ? date(row.sessionDate) : '', row.mode ? t(`finance.modes.${row.mode}`) : ''].filter(Boolean).join(' · ')}
                                </span>
                              </Td>
                              <Td className="font-semibold">{dollars(row.total)}</Td>
                              <Td>{dollars(row.paid)}</Td>
                              <Td className={row.due > 0 ? 'text-rose-600' : ''}>{dollars(row.due)}</Td>
                            </tr>
                          ))}
                        </tbody>
                      </DataTable>
                      <MobileCards>
                        {data.invoices.map((row) => (
                          <RecordCard
                            key={row.invoiceId}
                            title={<Link to={`/app/billing/${row.invoiceId}`}>{`${row.number} ${row.patientName}`.trim()}</Link>}
                            meta={
                              <>
                                <p>{date(row.issuedOn)}{row.doctorName ? ` · ${row.doctorName}` : ''}</p>
                                <p>{row.description}</p>
                                <p>{t('usdAccounts.paid')}: {dollars(row.paid)} · {t('usdAccounts.due')}: <span className={row.due > 0 ? 'text-rose-600' : ''}>{dollars(row.due)}</span></p>
                              </>
                            }
                            action={<span className="font-semibold">{dollars(row.total)}</span>}
                          />
                        ))}
                      </MobileCards>
                    </>
                  )}
                </section>

                {data.payments.length > 0 ? (
                  <section className="space-y-3">
                    <h2 className="text-base font-semibold">{t('usdAccounts.payments')}</h2>
                    <DataTable>
                      <THead><tr><Th>{t('common.date')}</Th><Th>{t('finance.invoice')}</Th><Th>{t('finance.patient')}</Th><Th>{t('common.method')}</Th><Th>{t('common.amount')}</Th></tr></THead>
                      <tbody>
                        {data.payments.map((row) => (
                          <tr key={row.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                            <Td>{date(row.paidOn)}</Td>
                            <Td><Link className="text-teal-700 dark:text-teal-300" to={`/app/billing/${row.invoiceId}`}>{row.number || '—'}</Link></Td>
                            <Td>{row.patientName}</Td>
                            <Td>{t(`methods.${row.method}`)}{row.kind === 'refund' ? ` · ${t('usdAccounts.refund')}` : ''}</Td>
                            <Td className={row.amount < 0 ? 'text-rose-600' : 'font-semibold'}>{dollars(row.amount)}</Td>
                          </tr>
                        ))}
                      </tbody>
                    </DataTable>
                    <MobileCards>
                      {data.payments.map((row) => (
                        <RecordCard
                          key={row.id}
                          title={`${row.number} ${row.patientName}`.trim()}
                          meta={<p>{date(row.paidOn)} · {t(`methods.${row.method}`)}{row.kind === 'refund' ? ` · ${t('usdAccounts.refund')}` : ''}</p>}
                          action={<span className={cn('font-semibold', row.amount < 0 && 'text-rose-600')}>{dollars(row.amount)}</span>}
                        />
                      ))}
                    </MobileCards>
                  </section>
                ) : null}
              </>
            )}
          </>
        ) : null}
      </QueryState>
    </div>
  )
}
