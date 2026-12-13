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
import { cardClass } from '../../../components/ui/styles.ts'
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

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('') || '؟'
}

/** The clinic's notes, a page at a time from the server, each as a card. */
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

  return (
    <QueryState isLoading={records.isLoading || doctors.isLoading} isError={records.isError} onRetry={() => void records.refetch()}>
      <PageHeader title={t('records.title')} description={me.data ? t('records.descriptionClinician') : t('records.description')} actions={me.data ? <Button onClick={() => setCreating(true)}>{t('records.add')}</Button> : undefined} />
      <div className="mb-3 max-w-md"><SearchInput label={t('records.search')} value={search} onChange={setSearch} /></div>
      <p className="mb-3 text-sm text-slate-500">{t('common.results', { count: records.data?.total ?? 0 })}</p>
      {items.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('records.empty')} /> : (
        <>
          <ul className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-3 ${records.isPlaceholderData ? 'opacity-60' : ''}`}>
            {items.map((record) => {
              const name = record.patientName || '—'
              const text = contentText(t, record.notesKey, record.notes) || contentText(t, record.diagnosisKey, record.diagnosis)
              return (
                <li key={record.id} className={`${cardClass} flex flex-col gap-3 p-4`}>
                  <div className="flex items-start gap-3">
                    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
                      {initials(name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link to={`/app/patients/${record.patientId}`} className="block truncate font-semibold text-slate-900 hover:text-teal-700 dark:text-slate-50">
                        {name}
                      </Link>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {formatDate(record.date, i18n.language)} · {findName(doctors.data, record.doctorId)}
                      </p>
                    </div>
                    {me.data ? <RecordActions onEdit={() => setEditing(record)} onDelete={() => remove(`/medical-records/${record.id}`)} /> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{t(`records.types.${record.type}`)}</Badge>
                    <RecordStatusBadge status={record.status} />
                    {record.type === 'general' ? null : <RiskBadge risk={record.risk} />}
                  </div>
                  {text ? <p className="line-clamp-3 text-sm whitespace-pre-line text-slate-600 dark:text-slate-300">{text}</p> : null}
                  <Link to={`/app/records/${record.id}`} className="mt-auto text-sm font-medium text-teal-700 dark:text-teal-300">
                    {t('common.view')}
                  </Link>
                </li>
              )
            })}
          </ul>
          <Pagination page={current} pages={records.data?.pages ?? 1} onPage={(number) => setPage({ number, search: settled })} />
        </>
      )}
      <Modal wide open={creating || Boolean(editing)} title={editing ? t('records.edit') : t('records.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? <RecordForm key={editing?.id ?? 'new'} record={editing ?? undefined} onDone={() => { setCreating(false); setEditing(null) }} /> : null}
      </Modal>
    </QueryState>
  )
}
