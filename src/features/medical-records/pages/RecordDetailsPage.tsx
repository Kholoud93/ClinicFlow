import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useDoctors, usePatients, useRecord } from '../../../hooks/use-clinic.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { RecordForm } from './RecordsPage.tsx'

export function RecordDetailsPage() {
  const { t, i18n } = useTranslation()
  const { recordId = '' } = useParams()
  const record = useRecord(recordId)
  const patients = usePatients()
  const doctors = useDoctors()
  const [editing, setEditing] = useState(false)
  const current = record.data

  return (
    <QueryState isLoading={record.isLoading || patients.isLoading || doctors.isLoading} isError={record.isError} onRetry={() => void record.refetch()}>
      {current ? (
        <div className="space-y-6">
          <Breadcrumbs items={[{ label: t('nav.records'), to: '/app/records' }, { label: findName(patients.data, current.patientId) }]} />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold">{contentText(t, current.diagnosisKey, current.diagnosis)}</h1>
              <p className="mt-1 text-sm text-slate-500">
                {findName(patients.data, current.patientId)} · {formatDate(current.date, i18n.language)} · {findName(doctors.data, current.doctorId)}
              </p>
            </div>
            <Button onClick={() => setEditing(true)}>{t('common.edit')}</Button>
          </div>
          <section className={cn(cardClass, 'grid gap-4 p-5 sm:grid-cols-3')}>
            {current.bloodPressure ? <p><span className="block text-xs text-slate-500">{t('records.bloodPressure')}</span>{current.bloodPressure}</p> : null}
            {current.heartRate > 0 ? <p><span className="block text-xs text-slate-500">{t('records.heartRate')}</span>{current.heartRate}</p> : null}
            {current.temperature > 0 ? <p><span className="block text-xs text-slate-500">{t('records.temperature')}</span>{current.temperature}</p> : null}
          </section>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="text-base font-semibold">{t('common.reason')}</h2>
            <p className="mt-2 text-sm">{contentText(t, current.reasonKey, current.reason)}</p>
            <h2 className="mt-5 text-base font-semibold">{t('records.clinicalNotes')}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{contentText(t, current.notesKey, current.notes)}</p>
            <h2 className="mt-5 text-base font-semibold">{t('records.treatment')}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{current.treatment || '—'}</p>
          </section>
          <Modal wide open={editing} title={t('records.edit')} onClose={() => setEditing(false)}>
            {editing ? <RecordForm record={current} onDone={() => setEditing(false)} /> : null}
          </Modal>
        </div>
      ) : (
        <EmptyState title={t('records.notFound')} description={t('records.notFoundDescription')} />
      )}
    </QueryState>
  )
}
