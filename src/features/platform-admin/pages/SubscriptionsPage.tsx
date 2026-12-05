import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useAdminClinics } from '../../../hooks/use-clinic.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney } from '../../../utils/formatDate.ts'
import { clinicPlans, planPrices } from '../../../utils/plans.ts'


export function SubscriptionsPage() {
  const { t, i18n } = useTranslation()
  const query = useAdminClinics({
    page: 1,
    search: '',
    status: 'all',
    subscriptionStatus: 'all',
  })
  const clinics = query.data?.items ?? []

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
      <div className="space-y-6">
        <PageHeader title={t('admin.subscriptions')} description={t('admin.subscriptionsDescription')} />
        <div className="grid gap-4 md:grid-cols-2">
          {clinicPlans.map((plan) => (
            <article key={plan} className={cn(cardClass, 'p-5')}>
              <h2 className="text-lg font-semibold">{t(`plans.${plan}`)}</h2>
              <p className="mt-2 text-2xl font-semibold">{t(`admin.feePer.${plan}`, { fee: formatMoney(planPrices[plan], i18n.language) })}</p>
              <p className="mt-2 text-sm text-slate-500">{t(`admin.planHint.${plan}`)}</p>
            </article>
          ))}
        </div>
        <DataTable>
          <THead>
            <tr>
              <Th>{t('common.name')}</Th>
              <Th>{t('common.plan')}</Th>
              <Th>{t('admin.fee')}</Th>
              <Th>{t('admin.subscriptionStatus')}</Th>
              <Th>{t('admin.subscriptionEnd')}</Th>
              <Th>{t('common.actions')}</Th>
            </tr>
          </THead>
          <tbody>
            {clinics.map((clinic) => (
              <tr key={clinic.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                <Td className="font-medium">{clinic.name}</Td>
                <Td>{t(`plans.${clinic.plan}`)}</Td>
                <Td>{t(`admin.feePer.${clinic.plan}`, { fee: formatMoney(clinic.annualFee, i18n.language) })}</Td>
                <Td><StatusBadge status={clinic.subscriptionStatus} /></Td>
                <Td>{clinic.subscriptionEndsAt ? formatDate(clinic.subscriptionEndsAt, i18n.language) : '—'}</Td>
                <Td>
                  <Link className="text-sm font-medium text-teal-700" to={`/admin/clinics/${clinic.id}`}>
                    {t('common.view')}
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        <MobileCards>
          {clinics.map((clinic) => (
            <RecordCard
              key={clinic.id}
              title={clinic.name}
              meta={<StatusBadge status={clinic.subscriptionStatus} />}
              action={(
                <Link className="text-sm font-medium text-teal-700" to={`/admin/clinics/${clinic.id}`}>
                  {t('common.view')}
                </Link>
              )}
            />
          ))}
        </MobileCards>
      </div>
    </QueryState>
  )
}
