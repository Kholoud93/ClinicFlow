import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useCollections } from '../../../hooks/use-clinic.ts'
import type { CollectionsOverview } from '../../../types/platform.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney, formatNumber } from '../../../utils/formatDate.ts'
import { CollectDialog, DiscountLabel } from '../components/SubscriptionBilling.tsx'
import { SubscriptionEnd } from '../components/SubscriptionEnd.tsx'

type Row = CollectionsOverview['clinics'][number]

/** What came in from the clinics and what each one still owes, with a button to record a payment. */
export function CollectionsPage() {
  const { t, i18n } = useTranslation()
  const query = useCollections()
  const [owingOnly, setOwingOnly] = useState(true)
  const [collecting, setCollecting] = useState<Row | null>(null)
  const lang = i18n.language
  const money = (value: number) => formatMoney(value, lang)
  const totals = query.data?.totals
  const rows = (query.data?.clinics ?? []).filter((row) => !owingOnly || row.outstanding > 0)

  const collectButton = (row: Row) => (
    <Button size="sm" variant={row.outstanding > 0 ? 'primary' : 'secondary'} onClick={() => setCollecting(row)}>
      <Wallet className="size-4" aria-hidden />
      {t('admin.collect.button')}
    </Button>
  )

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
      <div className="space-y-6">
        <PageHeader title={t('admin.collections.title')} description={t('admin.collections.description')} />
        {totals ? (
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {([
              ['receivedThisMonth', money(totals.receivedThisMonth)],
              ['receivedThisYear', money(totals.receivedThisYear)],
              ['received', money(totals.received)],
            ] as const).map(([key, value]) => (
              <div key={key} className={cn(cardClass, 'p-4')}>
                <dt className="text-xs text-slate-500">{t(`admin.collections.${key}`)}</dt>
                <dd className="mt-1 font-num text-2xl font-semibold">{value}</dd>
              </div>
            ))}
            <div className={cn(cardClass, 'p-4', totals.outstanding > 0 && 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40')}>
              <dt className="text-xs text-slate-500">{t('admin.collections.outstanding')}</dt>
              <dd className={cn('mt-1 font-num text-2xl font-semibold', totals.outstanding > 0 && 'text-amber-800 dark:text-amber-200')}>{money(totals.outstanding)}</dd>
              <dd className="mt-1 text-xs text-slate-500">{t('admin.collections.owing', { count: totals.owing, value: formatNumber(totals.owing, lang) })}</dd>
            </div>
          </dl>
        ) : null}

        <div className="flex flex-wrap gap-1" role="tablist">
          {([true, false] as const).map((value) => (
            <button
              key={String(value)}
              type="button"
              role="tab"
              aria-selected={owingOnly === value}
              onClick={() => setOwingOnly(value)}
              className={cn('rounded-full px-3 py-1 text-sm', owingOnly === value ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200')}
            >
              {t(value ? 'admin.collections.owingOnly' : 'admin.collections.all')}
            </button>
          ))}
        </div>

        {rows.length === 0 ? (
          <p className={cn(cardClass, 'p-6 text-center text-sm text-slate-500')}>{t(owingOnly ? 'admin.collections.nobodyOwes' : 'admin.collections.empty')}</p>
        ) : (
          <>
            <DataTable>
              <THead>
                <tr>
                  <Th>{t('common.name')}</Th>
                  <Th>{t('admin.balance.due')}</Th>
                  <Th>{t('admin.balance.paid')}</Th>
                  <Th>{t('admin.balance.outstanding')}</Th>
                  <Th>{t('admin.collections.lastPaid')}</Th>
                  <Th>{t('admin.subscriptionEnd')}</Th>
                  <Th><span className="sr-only">{t('common.actions')}</span></Th>
                </tr>
              </THead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <Td>
                      <Link className="font-medium text-slate-900 hover:underline dark:text-slate-50" to={`/admin/clinics/${row.id}`}>{row.name}</Link>
                      <span className="mt-1 flex flex-wrap items-center gap-1 text-xs text-slate-500">
                        {t('admin.nextRenewal', { price: money(row.nextPrice) })}
                        <DiscountLabel discount={row.discount} plan={row.plan} />
                      </span>
                    </Td>
                    <Td className="font-num">{money(row.due)}</Td>
                    <Td className="font-num">{money(row.paid)}</Td>
                    <Td className={cn('font-num font-semibold', row.outstanding > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400')}>{money(row.outstanding)}</Td>
                    <Td>{row.lastPaidAt ? formatDate(row.lastPaidAt, lang) : '—'}</Td>
                    <Td><SubscriptionEnd date={row.subscriptionEndsAt} /></Td>
                    <Td className="text-end">{collectButton(row)}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <MobileCards>
              {rows.map((row) => (
                <RecordCard
                  key={row.id}
                  title={<Link to={`/admin/clinics/${row.id}`} className="hover:underline">{row.name}</Link>}
                  meta={(
                    <>
                      <p>{t('admin.balance.outstanding')}: <span className={cn('font-num font-semibold', row.outstanding > 0 && 'text-amber-700 dark:text-amber-300')}>{money(row.outstanding)}</span></p>
                      <p>{t('admin.balance.paid')}: <span className="font-num">{money(row.paid)}</span> · {t('admin.balance.due')}: <span className="font-num">{money(row.due)}</span></p>
                      <DiscountLabel discount={row.discount} plan={row.plan} />
                    </>
                  )}
                  action={collectButton(row)}
                />
              ))}
            </MobileCards>
          </>
        )}

        {collecting ? (
          <CollectDialog open clinicId={collecting.id} clinicName={collecting.name} outstanding={collecting.outstanding} onClose={() => setCollecting(null)} />
        ) : null}
      </div>
    </QueryState>
  )
}
