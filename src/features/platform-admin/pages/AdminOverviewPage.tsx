import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { StatCard } from '../../../components/common/StatCard.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAdminOverview } from '../../../hooks/use-clinic.ts'
import { DemoAdminCard } from '../../demo/DemoAdminCard.tsx'
import { cn } from '../../../utils/cn.ts'
import { formatMoney, formatNumber } from '../../../utils/formatDate.ts'

export function AdminOverviewPage() {
  const { t, i18n } = useTranslation()
  const query = useAdminOverview()

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
      {query.data ? (
        <div className="space-y-6">
          <PageHeader title={t('admin.title')} description={t('admin.description')} />
          <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard tone="teal" label={t('admin.totalClinics')} value={formatNumber(query.data.total, i18n.language)} />
            <StatCard tone="emerald" label={t('admin.activeClinics')} value={formatNumber(query.data.active, i18n.language)} />
            <StatCard tone="amber" label={t('admin.trialClinics')} value={formatNumber(query.data.trial, i18n.language)} />
            <StatCard tone="violet" label={t('admin.arr')} value={formatMoney(query.data.arr, i18n.language)} />
          </div>
          <DemoAdminCard />
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('admin.clinics')}</h2>
            <ul className="space-y-2">
              {query.data.clinics.map((clinic) => (
                <li key={clinic.id}>
                  <Link to={`/admin/clinics/${clinic.id}`} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <span>
                      <span className="block text-sm font-medium">{clinic.name}</span>
                      <span className="block text-xs text-slate-500">{clinic.city}</span>
                    </span>
                    <StatusBadge status={clinic.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}
    </QueryState>
  )
}
