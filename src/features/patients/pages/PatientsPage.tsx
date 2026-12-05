import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { Pagination } from '../../../components/shared/Pagination.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { buttonClassName } from '../../../components/ui/styles.ts'
import { usePagedItems } from '../../../hooks/use-paged-items.ts'
import { useCan, useCanDelete, useCanImportPatients, usePatients } from '../../../hooks/use-clinic.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { fullName } from '../../../utils/people.ts'
import { PatientFilters } from '../components/PatientFilters.tsx'
import { PatientForm } from '../components/PatientForm.tsx'
import { PatientsTable } from '../components/PatientsTable.tsx'

export function PatientsPage() {
  const { t } = useTranslation()
  const query = usePatients()
  const canImport = useCanImportPatients()
  const canEdit = useCan('patients.edit')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [editing, setEditing] = useState<Patient | null>(null)
  const [creating, setCreating] = useState(false)
  const remove = useRecordDelete()
  const canDelete = useCanDelete('patients')
  const filtered = (query.data ?? []).filter((patient) => {
    const haystack = `${fullName(patient)} ${patient.email} ${patient.phone} ${patient.secondPhone} #${patient.fileNumber ?? ''} ${patient.tags.join(' ')}`.toLowerCase()
    const fileMatch = /^#?\d+$/.test(search.trim()) && String(patient.fileNumber ?? '') === search.trim().replace('#', '')
    const matchesSearch = fileMatch || haystack.includes(search.trim().toLowerCase())
    const matchesStatus = status === 'all' || patient.status === status
    return matchesSearch && matchesStatus
  })
  const page = usePagedItems(filtered, `${search}:${status}`)

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
      <PageHeader
        title={t('patients.title')}
        description={t('patients.description')}
        actions={
          <>
            {canImport ? (
              <Link to="/app/patients/import" className={buttonClassName('secondary')}>
                {t('patients.import.open')}
              </Link>
            ) : null}
            {canEdit ? <Button onClick={() => setCreating(true)}>{t('patients.add')}</Button> : null}
          </>
        }
      />
      <PatientFilters search={search} status={status} onSearch={setSearch} onStatus={setStatus} />
      <p className="mb-3 text-sm text-slate-500">{t('common.results', { count: filtered.length })}</p>
      {filtered.length === 0 ? (
        <EmptyState title={t('common.emptyTitle')} description={t('patients.empty')} />
      ) : (
        <>
          <PatientsTable patients={page.items} onEdit={canEdit ? setEditing : undefined} onDelete={canDelete ? (patient) => remove(`/patients/${patient.id}`) : undefined} />
          <Pagination page={page.page} pages={page.pages} onPage={page.setPage} />
        </>
      )}
      <Modal wide open={creating || Boolean(editing)} title={editing ? t('patients.edit') : t('patients.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? (
          <PatientForm
            key={editing?.id ?? 'new'}
            patient={editing ?? undefined}
            onCancel={() => { setCreating(false); setEditing(null) }}
            onSaved={() => { setCreating(false); setEditing(null) }}
          />
        ) : null}
      </Modal>
    </QueryState>
  )
}
