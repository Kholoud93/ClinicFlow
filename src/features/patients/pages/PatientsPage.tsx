import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { Pagination } from '../../../components/shared/Pagination.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Menu, MenuItem } from '../../../components/ui/Menu.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { usePatientDelete } from '../../../hooks/use-patient-delete.tsx'
import { usePagedItems } from '../../../hooks/use-paged-items.ts'
import { useCan, useCanDelete, useCanImportPatients, useMyClinicRole, usePatients } from '../../../hooks/use-clinic.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { fullName } from '../../../utils/people.ts'
import { PatientExportMenu } from '../components/PatientExportMenu.tsx'
import { PatientFilters } from '../components/PatientFilters.tsx'
import { PatientForm } from '../components/PatientForm.tsx'
import { PatientsTable } from '../components/PatientsTable.tsx'
import { AddPatientFlow } from '../../dashboard/components/QuickBooking.tsx'
import { matchesSearch as textMatches } from '../../../utils/search-text.ts'

export function PatientsPage() {
  const { t } = useTranslation()
  const query = usePatients()
  const canImport = useCanImportPatients()
  const myRole = useMyClinicRole()
  const canEdit = useCan('patients.edit')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [editing, setEditing] = useState<Patient | null>(null)
  const [creating, setCreating] = useState(false)
  const [createTitle, setCreateTitle] = useState('')
  const { remove, dialog: deleteDialog } = usePatientDelete()
  const canDelete = useCanDelete('patients')
  const filtered = (query.data ?? []).filter((patient) => !patient.deleted).filter((patient) => {
    const haystack = `${fullName(patient)} ${patient.email} ${patient.phone} ${patient.secondPhone} #${patient.fileNumber ?? ''} ${patient.tags.join(' ')}`.toLowerCase()
    const fileMatch = /^#?\d+$/.test(search.trim()) && String(patient.fileNumber ?? '') === search.trim().replace('#', '')
    const matchesSearch = fileMatch || textMatches(haystack, search)
    const matchesStatus = status === 'all' || patient.status === status
    return matchesSearch && matchesStatus
  })
  const page = usePagedItems(filtered, `${search}:${status}`)
  const navigate = useNavigate()
  // Patients ticked for export; with none ticked, the export takes the whole filtered list.
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const picked = filtered.filter((patient) => selected.has(patient.id))
  const toggle = (patient: Patient) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(patient.id)) next.delete(patient.id)
      else next.add(patient.id)
      return next
    })
  const selectPage = (checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      for (const patient of page.items) {
        if (checked) next.add(patient.id)
        else next.delete(patient.id)
      }
      return next
    })

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
      <PageHeader
        title={t('patients.title')}
        description={t('patients.description')}
        actions={
          <>
            {canImport ? (
              <Menu label={t('patients.import.open')} trigger={<Button variant="secondary">{t('patients.import.open')}</Button>}>
                <MenuItem onSelect={() => navigate('/app/patients/import')}>{t('patients.import.patientsOption')}</MenuItem>
                <MenuItem onSelect={() => navigate('/app/patients/import-records')}>{t('patients.import.recordsOption')}</MenuItem>
                {myRole === 'owner' || myRole === 'admin' ? (
                  <MenuItem onSelect={() => navigate('/app/patients/import-appointments')}>{t('patients.import.appointmentsOption')}</MenuItem>
                ) : null}
              </Menu>
            ) : null}
            <PatientExportMenu
              patients={picked.length ? picked : filtered}
              label={picked.length ? t('patients.export.selected', { count: picked.length }) : undefined}
            />
            {canEdit ? <Button onClick={() => setCreating(true)}>{t('patients.add')}</Button> : null}
          </>
        }
      />
      <PatientFilters search={search} status={status} onSearch={setSearch} onStatus={setStatus} />
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm text-slate-500">
        <p>{t('common.results', { count: filtered.length })}</p>
        {canImport && picked.length ? (
          <>
            <span>{t('patients.export.pickedCount', { count: picked.length })}</span>
            <button type="button" className="font-medium text-teal-700 dark:text-teal-300" onClick={() => setSelected(new Set(filtered.map((patient) => patient.id)))}>
              {t('patients.export.selectAll', { count: filtered.length })}
            </button>
            <button type="button" className="font-medium text-teal-700 dark:text-teal-300" onClick={() => setSelected(new Set())}>
              {t('patients.export.clear')}
            </button>
          </>
        ) : null}
      </div>
      {filtered.length === 0 ? (
        <EmptyState title={t('common.emptyTitle')} description={t('patients.empty')} />
      ) : (
        <>
          <PatientsTable
            patients={page.items}
            onEdit={canEdit ? setEditing : undefined}
            onDelete={canDelete ? (patient) => remove(patient.id) : undefined}
            selected={selected}
            onSelect={canImport ? toggle : undefined}
            onSelectPage={selectPage}
          />
          <Pagination page={page.page} pages={page.pages} onPage={page.setPage} />
        </>
      )}
      <Modal wide open={creating} title={createTitle || t('patients.add')} onClose={() => { setCreating(false); setCreateTitle('') }}>
        {creating ? <AddPatientFlow onClose={() => { setCreating(false); setCreateTitle('') }} onTitle={setCreateTitle} /> : null}
      </Modal>
      <Modal wide open={Boolean(editing)} title={t('patients.edit')} onClose={() => setEditing(null)}>
        {editing ? (
          <PatientForm
            key={editing.id}
            patient={editing}
            onCancel={() => setEditing(null)}
            onSaved={() => setEditing(null)}
          />
        ) : null}
      </Modal>
      {deleteDialog}
    </QueryState>
  )
}
