import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useDoctors, useMyClinicianProfile, useMyClinicRole, usePatients, useTreatmentPlan } from '../../../hooks/use-clinic.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { TreatmentPlanForm } from '../components/TreatmentPlanForm.tsx'

export function TreatmentPlanDetailsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const remove = useRecordDelete(() => navigate('/app/treatment-plans'))
  const { planId = '' } = useParams()
  const plan = useTreatmentPlan(planId)
  const patients = usePatients()
  const doctors = useDoctors()
  const me = useMyClinicianProfile()
  const [editing, setEditing] = useState(false)
  const current = plan.data
  const canWrite = me.data?.department === 'therapy'
  const myRole = useMyClinicRole()
  const canManage = canWrite || myRole === 'owner' || myRole === 'admin'

  return (
    <QueryState isLoading={plan.isLoading || patients.isLoading || doctors.isLoading} isError={plan.isError} onRetry={() => void plan.refetch()}>
      {current ? (
        <div className="space-y-6">
          <Breadcrumbs items={[{ label: t('nav.treatmentPlans'), to: '/app/treatment-plans' }, { label: findName(patients.data, current.patientId) }]} />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <StatusBadge status={current.status} />
              <h1 dir="auto" className="mt-2 text-2xl font-semibold">{current.focus}</h1>
              <p className="mt-1 text-sm text-slate-500">
                {findName(patients.data, current.patientId)} · {findName(doctors.data, current.doctorId)} · {current.frequency}
              </p>
            </div>
            {canManage ? <RecordActions onEdit={() => setEditing(true)} onDelete={() => remove(`/treatment-plans/${current.id}`)} /> : null}
          </div>
          <section className={cn(cardClass, 'grid gap-4 p-5 sm:grid-cols-2')}>
            <p><span className="block text-xs text-slate-500">{t('treatmentPlans.startDate')}</span>{formatDate(current.startDate, i18n.language)}</p>
            <p><span className="block text-xs text-slate-500">{t('treatmentPlans.reviewDate')}</span>{formatDate(current.reviewDate, i18n.language)}</p>
          </section>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="text-base font-semibold">{t('treatmentPlans.goals')}</h2>
            <ul className="mt-3 list-disc space-y-1 ps-5 text-sm">
              {current.goals.map((goal) => <li key={goal} dir="auto">{goal}</li>)}
            </ul>
          </section>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="text-base font-semibold">{t('treatmentPlans.interventions')}</h2>
            <p dir="auto" className="mt-3 whitespace-pre-line text-sm">{current.interventions || '—'}</p>
          </section>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="text-base font-semibold">{t('common.notes')}</h2>
            <p dir="auto" className="mt-3 whitespace-pre-line text-sm">{current.notes || '—'}</p>
          </section>
          <Modal wide open={editing} title={t('treatmentPlans.edit')} onClose={() => setEditing(false)}>
            {editing ? <TreatmentPlanForm plan={current} onDone={() => setEditing(false)} /> : null}
          </Modal>
        </div>
      ) : (
        <EmptyState title={t('treatmentPlans.notFound')} description={t('treatmentPlans.notFoundDescription')} />
      )}
    </QueryState>
  )
}
