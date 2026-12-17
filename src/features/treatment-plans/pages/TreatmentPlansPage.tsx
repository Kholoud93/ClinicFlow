import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useDoctors, useMyClinicianProfile, useMyClinicRole, usePatients, useTreatmentPlans } from '../../../hooks/use-clinic.ts'
import type { TreatmentPlan } from '../../../types/treatment-plan.types.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { TreatmentPlanForm } from '../components/TreatmentPlanForm.tsx'
import { matchesSearch } from '../../../utils/search-text.ts'

export function TreatmentPlansPage() {
  const { t, i18n } = useTranslation()
  const plans = useTreatmentPlans()
  const patients = usePatients()
  const doctors = useDoctors()
  const me = useMyClinicianProfile()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<TreatmentPlan | null>(null)
  const remove = useRecordDelete()
  const canWrite = me.data?.department === 'therapy'
  const myRole = useMyClinicRole()
  const canManage = canWrite || myRole === 'owner' || myRole === 'admin'
  const filtered = (plans.data ?? []).filter((plan) => {
    const label = `${findName(patients.data, plan.patientId)} ${plan.focus}`.toLowerCase()
    return matchesSearch(label, search)
  })

  return (
    <QueryState isLoading={plans.isLoading || patients.isLoading || doctors.isLoading} isError={plans.isError} onRetry={() => void plans.refetch()}>
      <PageHeader
        title={t('treatmentPlans.title')}
        description={t('treatmentPlans.description')}
        actions={canWrite ? <Button onClick={() => setCreating(true)}>{t('treatmentPlans.add')}</Button> : undefined}
      />
      <div className="mb-4 max-w-md"><SearchInput label={t('treatmentPlans.search')} value={search} onChange={setSearch} /></div>
      {filtered.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('treatmentPlans.empty')} /> : (
        <>
          <DataTable>
            <THead>
              <tr>
                <Th>{t('common.patient')}</Th>
                <Th>{t('treatmentPlans.focus')}</Th>
                <Th>{t('common.status')}</Th>
                <Th>{t('treatmentPlans.frequency')}</Th>
                <Th>{t('treatmentPlans.reviewDate')}</Th>
                <Th>{t('records.clinician')}</Th>
                <Th>{t('common.actions')}</Th>
              </tr>
            </THead>
            <tbody>
              {filtered.map((plan) => (
                <tr key={plan.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="font-medium">{findName(patients.data, plan.patientId)}</Td>
                  <Td>{plan.focus}</Td>
                  <Td><StatusBadge status={plan.status} /></Td>
                  <Td>{plan.frequency}</Td>
                  <Td>{formatDate(plan.reviewDate, i18n.language)}</Td>
                  <Td>{findName(doctors.data, plan.doctorId)}</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <Link className="text-sm font-medium text-teal-700" to={`/app/treatment-plans/${plan.id}`}>{t('common.view')}</Link>
                      {canManage ? <RecordActions onEdit={() => setEditing(plan)} onDelete={() => remove(`/treatment-plans/${plan.id}`)} /> : null}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {filtered.map((plan) => (
              <RecordCard
                key={plan.id}
                title={findName(patients.data, plan.patientId)}
                meta={<p>{plan.focus}</p>}
                action={<div className="flex flex-col items-end gap-2"><Link className="text-sm font-medium text-teal-700" to={`/app/treatment-plans/${plan.id}`}>{t('common.view')}</Link>{canManage ? <RecordActions onEdit={() => setEditing(plan)} onDelete={() => remove(`/treatment-plans/${plan.id}`)} /> : null}</div>}
              />
            ))}
          </MobileCards>
        </>
      )}
      <Modal wide open={creating || Boolean(editing)} title={editing ? t('treatmentPlans.edit') : t('treatmentPlans.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? <TreatmentPlanForm key={editing?.id ?? 'new'} plan={editing ?? undefined} onDone={() => { setCreating(false); setEditing(null) }} /> : null}
      </Modal>
    </QueryState>
  )
}
