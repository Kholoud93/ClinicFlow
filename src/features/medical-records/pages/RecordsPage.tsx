import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { Pagination } from '../../../components/shared/Pagination.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { useDoctors, useMyClinicianProfile, useRecordsPage } from '../../../hooks/use-clinic.ts'
import type { MedicalRecord } from '../../../types/record.types.ts'
import { contentText } from '../../../utils/content.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { RecordForm } from '../components/RecordForm.tsx'
import { RecordStatusBadge } from '../components/RecordStatusBadge.tsx'
import { RiskBadge } from '../components/RiskBadge.tsx'

/** Typing settles for a moment before the server is asked. */
function useSettled(value: string, delay = 350) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}

/** The clinic's notes, a page at a time from the server. */
export function RecordsPage() {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const settled = useSettled(search)
  const [page, setPage] = useState({ number: 1, search: '' })
  // A new search starts from the first page.
  const current = page.search === settled ? page.number : 1
  const records = useRecordsPage(current, settled)
  const doctors = useDoctors()
  const me = useMyClinicianProfile()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<MedicalRecord | null>(null)
  const remove = useRecordDelete()
  const items = records.data?.items ?? []
  // A page left empty (its last note deleted, or fewer notes now) falls back to the last page that has notes.
  const lastPage = Math.max(1, records.data?.pages ?? 1)
  const emptied = !records.isPlaceholderData && records.data !== undefined && items.length === 0 && current > 1
  if (emptied) setPage({ number: Math.min(current - 1, lastPage), search: settled })
  const actions = (record: MedicalRecord) => (
    <div className="flex items-center gap-2">
      <Link className="text-sm font-medium text-teal-700" to={`/app/records/${record.id}`}>{t('common.view')}</Link>
      {/* Only what the server allows: the author's drafts, or any note for the owner or an admin. */}
      {record.permissions.canEdit || record.permissions.canDelete ? (
        <RecordActions
          onEdit={record.permissions.canEdit ? () => setEditing(record) : undefined}
          onDelete={record.permissions.canDelete ? () => remove(`/medical-records/${record.id}`) : undefined}
        />
      ) : null}
    </div>
  )

  return (
    <QueryState isLoading={records.isLoading || doctors.isLoading} isError={records.isError} onRetry={() => void records.refetch()}>
      <PageHeader title={t('records.title')} description={me.data ? t('records.descriptionClinician') : t('records.description')} actions={me.data ? <Button onClick={() => setCreating(true)}>{t('records.add')}</Button> : undefined} />
      <div className="mb-3 max-w-md"><SearchInput label={t('records.search')} value={search} onChange={setSearch} /></div>
      <p className="mb-3 text-sm text-slate-500">{t('common.results', { count: records.data?.total ?? 0 })}</p>
      {items.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('records.empty')} /> : (
        <div className={records.isPlaceholderData ? 'opacity-60' : undefined}>
          <DataTable>
            <THead><tr><Th>{t('common.patient')}</Th><Th>{t('common.date')}</Th><Th>{t('records.noteType')}</Th><Th>{t('records.diagnosis')}</Th><Th>{t('records.risk')}</Th><Th>{t('records.clinician')}</Th><Th>{t('common.status')}</Th><Th>{t('common.actions')}</Th></tr></THead>
            <tbody>
              {items.map((record) => (
                <tr key={record.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="font-medium text-slate-900 dark:text-slate-50">
                    <Link to={`/app/patients/${record.patientId}`} className="hover:text-teal-700">{record.patientName || '—'}</Link>
                  </Td>
                  <Td>{formatDate(record.date, i18n.language)}</Td>
                  <Td><Badge>{t(`records.types.${record.type}`)}</Badge></Td>
                  <Td>{contentText(t, record.diagnosisKey, record.diagnosis) || '—'}{record.diagnosisCode ? <span className="ms-1 text-xs text-slate-500">({record.diagnosisCode})</span> : null}</Td>
                  <Td>{record.type === 'general' ? '—' : <RiskBadge risk={record.risk} />}</Td>
                  <Td>{findName(doctors.data, record.doctorId)}</Td>
                  <Td><RecordStatusBadge status={record.status} /></Td>
                  <Td>{actions(record)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {items.map((record) => (
              <RecordCard
                key={record.id}
                title={record.patientName || '—'}
                meta={
                  <>
                    <p>{formatDate(record.date, i18n.language)} · {findName(doctors.data, record.doctorId)}</p>
                    <span className="flex flex-wrap gap-2">
                      <Badge>{t(`records.types.${record.type}`)}</Badge>
                      <RecordStatusBadge status={record.status} />
                    </span>
                  </>
                }
                action={actions(record)}
              />
            ))}
          </MobileCards>
          <Pagination page={current} pages={records.data?.pages ?? 1} onPage={(number) => setPage({ number, search: settled })} />
        </div>
      )}
      <Modal wide open={creating || Boolean(editing)} title={editing ? t('records.edit') : t('records.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? <RecordForm key={editing?.id ?? 'new'} record={editing ?? undefined} onDone={() => { setCreating(false); setEditing(null) }} /> : null}
      </Modal>
    </QueryState>
  )
}
