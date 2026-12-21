import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { StatCard } from '../../../components/common/StatCard.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { TrendChart } from '../../../components/shared/TrendChart.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useReport } from '../../../hooks/use-clinic.ts'
import type { ReportRange } from '../../../types/dashboard.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatMoney, formatNumber } from '../../../utils/formatDate.ts'

export function ReportsPage() {
  const { t, i18n } = useTranslation()
  const [range, setRange] = useState<ReportRange>('30d')
  const query = useReport(range)
  const data = query.data
  const maxStatus = Math.max(...(data?.appointmentsByStatus.map((item) => item.value) ?? [1]), 1)
  const mixColors = ['bg-teal-600', 'bg-sky-500', 'bg-amber-500', 'bg-violet-500', 'bg-rose-500', 'bg-emerald-500']
  // Each status keeps one colour (completed green, cancelled red), whatever its place in the list.
  const statusColors: Record<string, string> = {
    pending: 'bg-sky-500',
    confirmed: 'bg-blue-600',
    arrived: 'bg-teal-600',
    'in-session': 'bg-violet-500',
    completed: 'bg-emerald-600',
    cancelled: 'bg-rose-500',
    'no-show': 'bg-slate-500',
  }

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
      {data ? (
        <div className="space-y-6">
          <PageHeader
            title={t('reports.title')}
            description={t('reports.description')}
            actions={
              <Select
                label={t('reports.range')}
                value={range}
                options={[
                  { value: '30d', label: t('reports.days30') },
                  { value: '90d', label: t('reports.days90') },
                  { value: '180d', label: t('reports.days180') },
                ]}
                onChange={(event) => setRange(event.target.value as ReportRange)}
              />
            }
          />
          <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard tone="amber" label={t('reports.collected')} value={formatMoney(data.revenue, i18n.language)} />
            <StatCard tone="sky" label={t('reports.visits')} value={formatNumber(data.appointments, i18n.language)} />
            <StatCard tone="violet" label={t('reports.newPatients')} value={formatNumber(data.newPatients, i18n.language)} />
            <StatCard tone="emerald" label={t('reports.completion')} value={`${formatNumber(data.completionRate, i18n.language)}%`} />
          </div>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('reports.revenue')}</h2>
            <TrendChart data={data.revenueTrend} language={i18n.language} kind="month" variant="bar" />
          </section>
          <div className="grid gap-6 xl:grid-cols-2">
            <section className={cn(cardClass, 'p-5')}>
              <h2 className="mb-4 text-base font-semibold">{t('reports.appointmentMix')}</h2>
              <ul className="space-y-3">
                {data.appointmentsByStatus.map((item, index) => (
                  <li key={item.status}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>{t(`status.${item.status}`)}</span>
                      <span>{formatNumber(item.value, i18n.language)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={cn('bar-grow h-2 origin-left rounded-full rtl:origin-right', statusColors[item.status] ?? mixColors[index % mixColors.length])}
                        style={{ width: `${(item.value / maxStatus) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section className={cn(cardClass, 'p-5')}>
              <h2 className="mb-4 text-base font-semibold">{t('reports.patientMix')}</h2>
              <ul className="space-y-3">
                {data.patientsByStatus.map((item, index) => (
                  <li key={item.status} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2">
                      <span className={cn('h-2.5 w-2.5 rounded-full', mixColors[index % mixColors.length])} />
                      {t(`status.${item.status}`)}
                    </span>
                    <span className="font-semibold">{formatNumber(item.value, i18n.language)}</span>
                  </li>
                ))}
              </ul>
              <h2 className="mt-6 mb-3 text-base font-semibold">{t('reports.topServices')}</h2>
              <ul className="space-y-2">
                {data.topServices.map((service) => (
                  <li key={service.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>{service.name}</span>
                    <span>{formatNumber(service.count, i18n.language)}{service.revenue > 0 ? ` · ${formatMoney(service.revenue, i18n.language, service.currency ?? 'EGP')}` : ''}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      ) : null}
    </QueryState>
  )
}
