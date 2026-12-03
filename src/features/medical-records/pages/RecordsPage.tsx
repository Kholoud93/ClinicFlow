import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useDoctors, useMyClinicianProfile, usePatients, useRecords } from '../../../hooks/use-clinic.ts'
import type { MedicalRecord } from '../../../types/record.types.ts'
import { contentText } from '../../../utils/content.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { RecordForm } from '../components/RecordForm.tsx'
import { RecordStatusBadge } from '../components/RecordStatusBadge.tsx'
import { RiskBadge } from '../components/RiskBadge.tsx'

export function RecordsPage() {
  const { t, i18n } = useTranslation()
  const records = useRecords()
  const patients = usePatients()
  const doctors = useDoctors()
  const me = useMyClinicianProfile()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<MedicalRecord | null>(null)
  const remove = useRecordDelete()
  const filtered = (records.data ?? []).filter((record) => {
    const label = `${findName(patients.data, record.patientId)} ${contentText(t, record.diagnosisKey, record.diagnosis)}`.toLowerCase()
    return label.includes(search.trim().toLowerCase())
  })

  return (
    <QueryState isLoading={records.isLoading || patients.isLoading || doctors.isLoading} isError={records.isError} onRetry={() => void records.refetch()}>
      <PageHeader title={t('records.title')} description={me.data ? t('records.descriptionClinician') : t('records.description')} actions={me.data ? <Button onClick={() => setCreating(true)}>{t('records.add')}</Button> : undefined} />
      <div className="mb-4 max-w-md"><SearchInput label={t('records.search')} value={search} onChange={setSearch} /></div>
      {filtered.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('records.empty')} /> : (
        <>
          <DataTable>
            <THead><tr><Th>{t('common.patient')}</Th><Th>{t('common.date')}</Th><Th>{t('records.noteType')}</Th><Th>{t('records.diagnosis')}</Th><Th>{t('records.risk')}</Th><Th>{t('records.clinician')}</Th><Th>{t('common.status')}</Th><Th>{t('common.actions')}</Th></tr></THead>
            <tbody>
              {filtered.map((record) => (
                <tr key={record.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="font-medium">{findName(patients.data, record.patientId)}</Td>
                  <Td>{formatDate(record.date, i18n.language)}</Td>
                  <Td><Badge>{t(`records.types.${record.type}`)}</Badge></Td>
                  <Td>{contentText(t, record.diagnosisKey, record.diagnosis)}{record.diagnosisCode ? <span className="ms-1 text-xs text-slate-500">({record.diagnosisCode})</span> : null}</Td>
                  <Td>{record.type === 'general' ? '—' : <RiskBadge risk={record.risk} />}</Td>
                  <Td>{findName(doctors.data, record.doctorId)}</Td>
                  <Td><RecordStatusBadge status={record.status} /></Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <Link className="text-sm font-medium text-teal-700" to={`/app/records/${record.id}`}>{t('common.view')}</Link>
                      {me.data ? <RecordActions onEdit={() => setEditing(record)} onDelete={() => remove(`/medical-records/${record.id}`)} /> : null}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {filtered.map((record) => (
              <RecordCard key={record.id} title={findName(patients.data, record.patientId)} meta={<p>{contentText(t, record.diagnosisKey, record.diagnosis)}</p>} action={<div className="flex flex-col items-end gap-2"><Link className="text-sm font-medium text-teal-700" to={`/app/records/${record.id}`}>{t('common.view')}</Link>{me.data ? <RecordActions onEdit={() => setEditing(record)} onDelete={() => remove(`/medical-records/${record.id}`)} /> : null}</div>} />
            ))}
          </MobileCards>
        </>
      )}
      <Modal wide open={creating || Boolean(editing)} title={editing ? t('records.edit') : t('records.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? <RecordForm key={editing?.id ?? 'new'} record={editing ?? undefined} onDone={() => { setCreating(false); setEditing(null) }} /> : null}
      </Modal>
    </QueryState>
  )
}
