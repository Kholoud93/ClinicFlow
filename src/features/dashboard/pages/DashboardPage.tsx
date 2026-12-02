import { useTranslation } from 'react-i18next'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { TrendChart } from '../../../components/shared/TrendChart.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useDashboard } from '../../../hooks/use-clinic.ts'
import { cn } from '../../../utils/cn.ts'
import { DashboardStats } from '../components/DashboardStats.tsx'
import { RecentActivity } from '../components/RecentPatients.tsx'
import { UpcomingAppointments } from '../components/UpcomingAppointments.tsx'

export function DashboardPage() {
  const { t, i18n } = useTranslation()
  const query = useDashboard()

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
      {query.data ? (
        <div className="space-y-6">
          <PageHeader title={t('dashboard.title')} description={t('dashboard.description', { name: query.data.clinicName })} />
          <DashboardStats summary={query.data} />
          <div className="grid gap-6 xl:grid-cols-2">
            <section className={cn(cardClass, 'p-5')}>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{t('dashboard.appointmentsChart')}</h2>
              <p className="mb-3 text-sm text-slate-500">{t('dashboard.appointmentsChartHint')}</p>
              <TrendChart data={query.data.appointmentTrend} language={i18n.language} kind="day" />
            </section>
            <section className={cn(cardClass, 'p-5')}>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{t('dashboard.revenueChart')}</h2>
              <p className="mb-3 text-sm text-slate-500">{t('dashboard.revenueChartHint')}</p>
              <TrendChart data={query.data.revenueTrend} language={i18n.language} kind="month" variant="bar" />
            </section>
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <UpcomingAppointments visits={query.data.upcoming} />
            <RecentActivity activities={query.data.activities} />
          </div>
        </div>
      ) : null}
    </QueryState>
  )
}
