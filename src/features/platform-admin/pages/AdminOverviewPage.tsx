import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { StatCard } from '../../../components/common/StatCard.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAdminOverview } from '../../../hooks/use-clinic.ts'
import type { PlatformStats } from '../../../types/platform.types.ts'
import { DemoAdminCard } from '../../demo/DemoAdminCard.tsx'
import { cn } from '../../../utils/cn.ts'
import { formatMoney, formatNumber } from '../../../utils/formatDate.ts'
import { LastActivity, SubscriptionEnd } from '../components/SubscriptionEnd.tsx'

/** Subscription income by month: one hue, thin bars, the amount on hover and in the screen-reader list. */
function IncomeChart({ income }: { income: PlatformStats['income'] }) {
  const { t, i18n } = useTranslation()
  const max = Math.max(...income.map((item) => item.total), 1)
  const monthName = (key: string) => new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-EG' : 'en', { month: 'short' })
    .format(new Date(`${key}-01T12:00:00Z`))
  const total = income.reduce((sum, item) => sum + item.total, 0)

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{t('admin.incomeTitle')}</h2>
        <p className="text-sm text-slate-500">{t('admin.incomeTotal')} <span className="font-num font-semibold text-slate-900 dark:text-slate-100">{formatMoney(total, i18n.language)}</span></p>
      </div>
      {total === 0 ? (
        <p className="text-sm text-slate-500">{t('admin.incomeEmpty')}</p>
      ) : (
        <ul className="flex h-40 items-end gap-3 border-b border-slate-200 dark:border-slate-700">
          {income.map((item) => (
            <li key={item.month} className="group relative flex h-full flex-1 flex-col justify-end">
              <span className="sr-only">{`${monthName(item.month)}: ${formatMoney(item.total, i18n.language)}`}</span>
              <span
                aria-hidden
                className="pointer-events-none absolute bottom-full start-1/2 mb-1 -translate-x-1/2 rounded-lg bg-slate-900 px-2 py-1 text-xs whitespace-nowrap text-white opacity-0 transition group-hover:opacity-100 rtl:translate-x-1/2 dark:bg-slate-100 dark:text-slate-900"
              >
                {formatMoney(item.total, i18n.language)}
              </span>
              <span
                aria-hidden
                className="mx-auto w-full max-w-10 rounded-t bg-teal-600 dark:bg-teal-400"
                style={{ height: `${item.total ? Math.max(3, (item.total / max) * 100) : 0}%` }}
              />
            </li>
          ))}
        </ul>
      )}
      {total > 0 ? (
        <ul aria-hidden className="mt-2 flex gap-3 text-center text-xs text-slate-500">
          {income.map((item) => <li key={item.month} className="flex-1">{monthName(item.month)}</li>)}
        </ul>
      ) : null}
    </section>
  )
}

export function AdminOverviewPage() {
  const { t, i18n } = useTranslation()
  const query = useAdminOverview()

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
      {query.data ? (
        <div className="space-y-6">
          <PageHeader title={t('admin.title')} description={t('admin.description')} />
          <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard tone="teal" label={t('admin.totalClinics')} value={formatNumber(query.data.total, i18n.language)} />
            <StatCard tone="emerald" label={t('admin.activeClinics')} value={formatNumber(query.data.active, i18n.language)} />
            <StatCard tone="amber" label={t('admin.trialClinics')} value={formatNumber(query.data.trial, i18n.language)} />
            <StatCard tone="teal" label={t('admin.newThisMonth')} value={formatNumber(query.data.newThisMonth, i18n.language)} />
            <StatCard tone="violet" label={t('admin.arr')} value={formatMoney(query.data.arr, i18n.language)} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className={cn(cardClass, 'p-5')}>
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold">{t('admin.renewalsTitle')}</h2>
                <Link className="text-sm font-medium text-teal-700 dark:text-teal-300" to="/admin/clinics?due=expiring">{t('admin.seeAll')}</Link>
              </div>
              {query.data.renewals.length === 0 ? (
                <p className="text-sm text-slate-500">{t('admin.renewalsEmpty')}</p>
              ) : (
                <ul className="space-y-1">
                  {query.data.renewals.map((clinic) => (
                    <li key={clinic.id}>
                      <Link to={`/admin/clinics/${clinic.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                        <span>
                          <span className="block text-sm font-medium">{clinic.name}</span>
                          <span className="block text-xs text-slate-500">{t(`admin.feePer.${clinic.plan}`, { fee: formatMoney(clinic.annualFee, i18n.language) })}</span>
                        </span>
                        <SubscriptionEnd date={clinic.subscriptionEndsAt} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={cn(cardClass, 'p-5')}>
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold">{t('admin.dormantTitle')}</h2>
                <Link className="text-sm font-medium text-teal-700 dark:text-teal-300" to="/admin/clinics?due=dormant">{t('admin.seeAll')}</Link>
              </div>
              <p className="mb-3 text-xs text-slate-500">{t('admin.dormantHint')}</p>
              {query.data.dormant.length === 0 ? (
                <p className="text-sm text-slate-500">{t('admin.dormantEmpty')}</p>
              ) : (
                <ul className="space-y-1">
                  {query.data.dormant.map((clinic) => (
                    <li key={clinic.id}>
                      <Link to={`/admin/clinics/${clinic.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                        <span>
                          <span className="block text-sm font-medium">{clinic.name}</span>
                          <span className="block text-xs text-slate-500">{clinic.city}</span>
                        </span>
                        <span className="text-sm"><LastActivity date={clinic.lastActivityAt} /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <IncomeChart income={query.data.income} />
          <DemoAdminCard visits={query.data.demoVisits} />
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('admin.latestClinics')}</h2>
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
