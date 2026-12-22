import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { DepartmentBadge } from '../../../components/shared/DepartmentBadge.tsx'
import { DepartmentFilter, type DepartmentFilterValue } from '../../../components/shared/DepartmentFilter.tsx'
import { useHasDepartments } from '../../../hooks/use-clinic.ts'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useCurrentClinic, useDoctors, useServices, useSpecialties } from '../../../hooks/use-clinic.ts'
import { clinicTypeProfile } from '../../../types/clinic-type.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fullName } from '../../../utils/people.ts'
import { DoctorForm } from '../components/DoctorForm.tsx'
import { matchesSearch } from '../../../utils/search-text.ts'

export function DoctorsPage() {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic()
  const mentalHealth = clinicTypeProfile(clinic.data?.type).departments.includes('psychiatry')
  const doctors = useDoctors()
  const specialties = useSpecialties()
  const services = useServices()
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState<DepartmentFilterValue>('all')
  const hasDepartments = useHasDepartments()
  const [editing, setEditing] = useState<Doctor | null>(null)
  const [creating, setCreating] = useState(false)
  const remove = useRecordDelete()
  // Online booking needs an active service the clinician offers in each
  // specialty; list the specialties where that is missing.
  function unbookableSpecialties(doctor: Doctor) {
    return (specialties.data ?? [])
      .filter((item) => !item.deleted && doctor.specialtyIds.includes(item.id))
      // Only a specialty with services to tick: one without any (an operating room) has nothing to fix here.
      .filter((item) => (services.data ?? []).some((service) => service.active && service.specialtyId === item.id))
      .filter((item) => !(services.data ?? []).some((service) => service.active && service.specialtyId === item.id && doctor.serviceIds.includes(service.id)))
      .map((item) => contentText(t, item.nameKey, item.name))
      .join(i18n.language.startsWith('ar') ? '، ' : ', ')
  }
  const filtered = (doctors.data ?? []).filter((doctor) => !doctor.deleted).filter((doctor) => department === 'all' || doctor.department === department).filter((doctor) => matchesSearch(fullName(doctor), search))

  return (
    <QueryState isLoading={doctors.isLoading || specialties.isLoading || services.isLoading} isError={doctors.isError || specialties.isError || services.isError} onRetry={() => void doctors.refetch()}>
      <PageHeader title={t(mentalHealth ? 'doctors.title' : 'doctors.generalTitle')} description={t(mentalHealth ? 'doctors.description' : 'doctors.generalDescription')} actions={<Button onClick={() => setCreating(true)}>{t('doctors.add')}</Button>} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-md">
          <SearchInput label={t('doctors.search')} value={search} onChange={setSearch} />
        </div>
        <DepartmentFilter value={department} onChange={setDepartment} />
      </div>
      {filtered.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('doctors.empty')} /> : (
        <>
          <DataTable>
            <THead>
              <tr>
                <Th>{t('common.name')}</Th>
                {hasDepartments ? <Th>{t('departments.label')}</Th> : null}
                <Th>{t('common.specialty')}</Th>
                <Th>{t('common.phone')}</Th>
                <Th>{t('common.status')}</Th>
                <Th>{t('common.actions')}</Th>
              </tr>
            </THead>
            <tbody>
              {filtered.map((doctor) => {
                const specialtyNames = (specialties.data ?? [])
                  .filter((item) => doctor.specialtyIds.includes(item.id))
                  .map((item) => contentText(t, item.nameKey, item.name))
                  .join(' · ')
                const notBookable = unbookableSpecialties(doctor)
                return (
                  <tr key={doctor.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <Td className="font-medium text-slate-900 dark:text-slate-50">{fullName(doctor)}</Td>
                    {hasDepartments ? <Td><DepartmentBadge department={doctor.department} /></Td> : null}
                    <Td>
                      {specialtyNames}
                      {notBookable ? <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{t('doctors.notBookable', { names: notBookable })}</p> : null}
                    </Td>
                    <Td>{doctor.phone}</Td>
                    <Td><StatusBadge status={doctor.status} /></Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <Link className="text-sm font-medium text-teal-700" to={`/app/doctors/${doctor.id}`}>{t('common.view')}</Link>
                        <RecordActions onEdit={() => setEditing(doctor)} onDelete={() => remove(`/doctors/${doctor.id}`)} />
                      </div>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </DataTable>
          <MobileCards>
            {filtered.map((doctor) => (
              <RecordCard
                key={doctor.id}
                title={fullName(doctor)}
                meta={
                  <div className="flex flex-wrap gap-2">
                    {hasDepartments ? <DepartmentBadge department={doctor.department} /> : null}
                    <StatusBadge status={doctor.status} />
                    {unbookableSpecialties(doctor) ? <p className="w-full text-xs text-amber-700 dark:text-amber-300">{t('doctors.notBookable', { names: unbookableSpecialties(doctor) })}</p> : null}
                  </div>
                }
                action={<div className="flex flex-col items-end gap-2"><Link className="text-sm font-medium text-teal-700" to={`/app/doctors/${doctor.id}`}>{t('common.view')}</Link><RecordActions onEdit={() => setEditing(doctor)} onDelete={() => remove(`/doctors/${doctor.id}`)} /></div>}
              />
            ))}
          </MobileCards>
        </>
      )}
      <Modal wide open={creating || Boolean(editing)} title={editing ? t('doctors.edit') : t('doctors.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? (
          <DoctorForm
            key={editing?.id ?? 'new'}
            doctor={editing ?? undefined}
            specialties={specialties.data ?? []}
            services={services.data ?? []}
            onCancel={() => { setCreating(false); setEditing(null) }}
            onSaved={() => { setCreating(false); setEditing(null) }}
          />
        ) : null}
      </Modal>
    </QueryState>
  )
}
