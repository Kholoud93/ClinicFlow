import { useTranslation } from 'react-i18next'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { useCan, useDashboard, useIsClinicalRole } from '../../../hooks/use-clinic.ts'
import { cn } from '../../../utils/cn.ts'
import { DashboardStats } from '../components/DashboardStats.tsx'
import { DashboardInvoices } from '../components/DashboardInvoices.tsx'
import { DayAppointments } from '../components/DayAppointments.tsx'
import { OnlineRequests } from '../components/OnlineRequests.tsx'
import { WhatsappReminders } from '../components/WhatsappReminders.tsx'
import { DaySummaryCard } from '../components/DaySummaryCard.tsx'
import { FollowUps } from '../components/FollowUps.tsx'
import { ToolsDue } from '../components/ToolsDue.tsx'
import { MyEarningsCard } from '../components/MyEarningsCard.tsx'

export function DashboardPage() {
  const { t } = useTranslation()
  const query = useDashboard()
  const seesAppointments = useCan('appointments.view')
  const seesBilling = useCan('billing.view')
  const remindsPatients = useCan('appointments.edit')
  const seesFinance = useCan('finance.view')
  // Clinicians see their own sessions and pay, without the clinic's finances.
  const isClinician = useIsClinicalRole()
  const sideColumn = seesBilling || remindsPatients || seesFinance

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
      {query.data ? (
        <div className="space-y-6">
          <PageHeader title={t('dashboard.title')} description={t('dashboard.description', { name: query.data.clinicName })} />
          <DashboardStats summary={query.data} />
          {isClinician ? <MyEarningsCard /> : null}
          {seesAppointments || sideColumn ? (
            <div className={cn('grid grid-cols-1 gap-6', seesAppointments && sideColumn && 'xl:grid-cols-3')}>
              {seesAppointments ? (
                <div className={cn('min-w-0', sideColumn && 'xl:col-span-2')}>
                  <DayAppointments />
                </div>
              ) : null}
              {sideColumn ? (
                <div className="space-y-6">
                  {seesFinance ? <DaySummaryCard /> : null}
                  {remindsPatients ? <OnlineRequests /> : null}
                  {remindsPatients ? <WhatsappReminders /> : null}
                  {remindsPatients ? <FollowUps /> : null}
                  <ToolsDue />
                  {seesBilling ? <DashboardInvoices /> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </QueryState>
  )
}
