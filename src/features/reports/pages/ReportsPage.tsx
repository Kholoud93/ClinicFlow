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
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { formatMoney, formatNumber } from '../../../utils/formatDate.ts'

export function ReportsPage() {
  const { t, i18n } = useTranslation()
  const [range, setRange] = useState<ReportRange>('30d')
  const query = useReport(range)
  const data = query.data
  const maxStatus = Math.max(...(data?.appointmentsByStatus.map((item) => item.value) ?? [1]), 1)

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
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={t('reports.collected')} value={formatMoney(data.revenue, i18n.language)} />
            <StatCard label={t('reports.visits')} value={formatNumber(data.appointments, i18n.language)} />
            <StatCard label={t('reports.newPatients')} value={formatNumber(data.newPatients, i18n.language)} />
            <StatCard label={t('reports.completion')} value={`${formatNumber(data.completionRate, i18n.language)}%`} />
          </div>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('reports.revenue')}</h2>
            <TrendChart data={data.revenueTrend} language={i18n.language} kind="month" variant="bar" />
          </section>
          <div className="grid gap-6 xl:grid-cols-2">
            <section className={cn(cardClass, 'p-5')}>
              <h2 className="mb-4 text-base font-semibold">{t('reports.appointmentMix')}</h2>
              <ul className="space-y-3">
                {data.appointmentsByStatus.map((item) => (
                  <li key={item.status}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>{t(`status.${item.status}`)}</span>
                      <span>{formatNumber(item.value, i18n.language)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-2 rounded-full bg-teal-700" style={{ width: `${(item.value / maxStatus) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section className={cn(cardClass, 'p-5')}>
              <h2 className="mb-4 text-base font-semibold">{t('reports.patientMix')}</h2>
              <ul className="space-y-3">
                {data.patientsByStatus.map((item) => (
                  <li key={item.status} className="flex items-center justify-between text-sm">
                    <span>{t(`status.${item.status}`)}</span>
                    <span className="font-semibold">{formatNumber(item.value, i18n.language)}</span>
                  </li>
                ))}
              </ul>
              <h2 className="mt-6 mb-3 text-base font-semibold">{t('reports.topServices')}</h2>
              <ul className="space-y-2">
                {data.topServices.map((service) => (
                  <li key={service.nameKey || service.name} className="flex items-center justify-between gap-3 text-sm">
                    <span>{contentText(t, service.nameKey, service.name)}</span>
                    <span>{formatNumber(service.count, i18n.language)} · {formatMoney(service.revenue, i18n.language)}</span>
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
