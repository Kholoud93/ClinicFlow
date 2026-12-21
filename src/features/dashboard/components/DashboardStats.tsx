import { CalendarDays, Stethoscope, Users, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatCard } from '../../../components/common/StatCard.tsx'
import { useSeesOwnOnly } from '../../../hooks/use-clinic.ts'
import type { DashboardSummary } from '../../../types/dashboard.types.ts'
import { formatMoney, formatNumber } from '../../../utils/formatDate.ts'

export function DashboardStats({ summary }: { summary: DashboardSummary }) {
  const { t, i18n } = useTranslation()
  // A clinician's home is about their own work; the clinic's head count is not.
  const ownOnly = useSeesOwnOnly()

  return (
    <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard tone="teal" icon={<Users className="h-5 w-5" />} label={t('dashboard.totalPatients')} value={formatNumber(summary.totalPatients, i18n.language)} />
      <StatCard tone="sky" icon={<CalendarDays className="h-5 w-5" />} label={t('dashboard.todayAppointments')} value={formatNumber(summary.todayAppointments, i18n.language)} />
      {ownOnly ? null : <StatCard tone="violet" icon={<Stethoscope className="h-5 w-5" />} label={t('dashboard.totalDoctors')} value={formatNumber(summary.totalDoctors, i18n.language)} />}
      {summary.monthRevenue !== null ? (
        <StatCard tone="amber" icon={<Wallet className="h-5 w-5" />} label={t('dashboard.monthRevenue')} value={formatMoney(summary.monthRevenue, i18n.language)} />
      ) : null}
    </div>
  )
}
