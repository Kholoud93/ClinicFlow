import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { toast } from 'sonner'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { useDoctors, useCanPrescribe, usePackages, usePatientPackages, usePatients, usePrescriptions, useRecord, useSignRecord } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { mentalStatusFields, organicHistoryFields, psychiatricRecordTypes } from '../../../types/record.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatTimestamp } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { PrescriptionForm } from '../../prescriptions/components/PrescriptionForm.tsx'
import { RecordForm } from '../components/RecordForm.tsx'
import { RecordAddenda } from '../components/RecordAddenda.tsx'
import { RecordStatusBadge } from '../components/RecordStatusBadge.tsx'
import { RiskBadge } from '../components/RiskBadge.tsx'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="mt-3 text-sm text-slate-700 dark:text-slate-200">{children}</div>
    </section>
  )
}

function Text({ value }: { value: string }) {
  return <p dir="auto" className="whitespace-pre-line">{value || '—'}</p>
}

export function RecordDetailsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const remove = useRecordDelete(() => navigate('/app/records'))
  const { recordId = '' } = useParams()
  const record = useRecord(recordId)
  const patients = usePatients()
  const doctors = useDoctors()
  const current = record.data
  const prescriptions = usePrescriptions(current?.patientId)
  const [editing, setEditing] = useState(false)
  const [prescribing, setPrescribing] = useState(false)
  const [signing, setSigning] = useState(false)
  const sign = useSignRecord()
  const packages = usePackages()
  const enrollments = usePatientPackages(current?.patientId)
  const psychiatric = current ? psychiatricRecordTypes.includes(current.type) : false
  const therapy = current?.type === 'therapy-session'
  const usedPackage = (enrollments.data ?? []).find((item) => item.id === current?.patientPackageId)
  const usedPackageName = (packages.data ?? []).find((item) => item.id === usedPackage?.packageId)?.name
  const canPrescribe = useCanPrescribe()
  const linked = (prescriptions.data ?? []).filter((item) => item.recordId === recordId)

  return (
    <QueryState isLoading={record.isLoading || patients.isLoading || doctors.isLoading} isError={record.isError} onRetry={() => void record.refetch()}>
      {current ? (
        <div className="space-y-6">
          <Breadcrumbs items={[{ label: t('nav.records'), to: '/app/records' }, { label: findName(patients.data, current.patientId) }]} />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{t(`records.types.${current.type}`)}</Badge>
                <RecordStatusBadge status={current.status} />
                {psychiatric || therapy ? <RiskBadge risk={current.risk} /> : null}
              </div>
              <h1 className="mt-2 flex flex-wrap items-baseline gap-x-3 text-2xl font-semibold">
                <span dir="auto">{contentText(t, current.diagnosisKey, current.diagnosis)}</span>
                {current.diagnosisCode ? <span dir="ltr" className="text-base font-normal text-slate-500">{current.diagnosisCode}</span> : null}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {findName(patients.data, current.patientId)} · {formatDate(current.date, i18n.language)} · {findName(doctors.data, current.doctorId)}
              </p>
              {current.signedAt ? (
                <p className="mt-1 text-xs text-slate-500">{t('records.signedOn', { date: formatTimestamp(current.signedAt, i18n.language) })}</p>
              ) : null}
            </div>
            <div className="flex gap-2">
              {canPrescribe && (psychiatric || current.type === 'general') ? <Button variant="secondary" onClick={() => setPrescribing(true)}>{t('prescriptions.add')}</Button> : null}
              {current.permissions.canEdit || current.permissions.canDelete ? (
                <RecordActions onEdit={current.permissions.canEdit ? () => setEditing(true) : undefined} onDelete={current.permissions.canDelete ? () => remove(`/medical-records/${current.id}`) : undefined} />
              ) : null}
              {current.permissions.canSign ? (
                <Button onClick={() => setSigning(true)}>{t('records.sign')}</Button>
              ) : null}
            </div>
          </div>

          <Section title={therapy ? t('records.sessionFocus') : current.type === 'psychiatric-assessment' ? t('records.complaintPatient') : t('records.chiefComplaint')}><Text value={contentText(t, current.reasonKey, current.reason)} /></Section>
          {current.type === 'psychiatric-assessment' ? (
            <>
              {current.complaintInformant ? <Section title={t('records.complaintInformant')}><Text value={current.complaintInformant} /></Section> : null}
              <Section title={t('records.historyOfPresentIllness')}><Text value={current.historyOfPresentIllness} /></Section>
              {organicHistoryFields.some((field) => current.organicHistory[field]) ? (
                <Section title={t('records.organicHistory')}>
                  <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    {organicHistoryFields.filter((field) => current.organicHistory[field]).map((field) => (
                      <div key={field}>
                        <dt className="text-xs text-slate-500">{t(`records.organic.${field}`)}</dt>
                        <dd dir="auto">{current.organicHistory[field]}</dd>
                      </div>
                    ))}
                  </dl>
                </Section>
              ) : null}
              {current.differentialDiagnosis ? <Section title={t('records.differentialDiagnosis')}><Text value={current.differentialDiagnosis} /></Section> : null}
            </>
          ) : null}

          {psychiatric ? (
            <>
              <Section title={t('records.mentalStatus')}>
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {mentalStatusFields.map((field) => (
                    <div key={field}>
                      <dt className="text-xs text-slate-500">{t(`records.mse.${field}`)}</dt>
                      <dd dir="auto">{current.mentalStatus[field] || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </Section>
              <Section title={t('records.riskAssessment')}>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(['suicide', 'selfHarm', 'harmToOthers'] as const).map((key) => (
                    <div key={key}>
                      <p className="text-xs text-slate-500">{t(`records.riskTypes.${key}`)}</p>
                      <div className="mt-1"><RiskBadge level={current.risk[key]} /></div>
                    </div>
                  ))}
                </div>
                {current.risk.notes ? <p dir="auto" className="mt-3 whitespace-pre-line">{current.risk.notes}</p> : null}
              </Section>
            </>
          ) : null}

          {therapy ? (
            <Section title={t('records.types.therapy-session')}>
              <dl className="grid gap-3">
                <div>
                  <dt className="text-xs text-slate-500">{t('records.modality')}</dt>
                  <dd dir="auto">{current.session.modality || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('records.interventions')}</dt>
                  <dd dir="auto" className="whitespace-pre-line">{current.session.interventions || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('records.response')}</dt>
                  <dd dir="auto" className="whitespace-pre-line">{current.session.response || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('records.homework')}</dt>
                  <dd dir="auto" className="whitespace-pre-line">{current.session.homework || '—'}</dd>
                </div>
                {usedPackage ? (
                  <div>
                    <dt className="text-xs text-slate-500">{t('records.sessionPackage')}</dt>
                    <dd>{usedPackageName} · {t('packages.usedOf', { used: usedPackage.sessionsUsed, total: usedPackage.sessionsTotal })}</dd>
                  </div>
                ) : null}
              </dl>
            </Section>
          ) : null}

          {therapy ? (
            <Section title={t('records.riskAssessment')}>
              <div className="grid gap-3 sm:grid-cols-3">
                {(['suicide', 'selfHarm', 'harmToOthers'] as const).map((key) => (
                  <div key={key}>
                    <p className="text-xs text-slate-500">{t(`records.riskTypes.${key}`)}</p>
                    <div className="mt-1"><RiskBadge level={current.risk[key]} /></div>
                  </div>
                ))}
              </div>
              {current.risk.notes ? <p dir="auto" className="mt-3 whitespace-pre-line">{current.risk.notes}</p> : null}
            </Section>
          ) : null}

          <Section title={therapy ? t('records.sessionNotes') : t('records.clinicalNotes')}><Text value={contentText(t, current.notesKey, current.notes)} /></Section>
          <Section title={t('records.plan')}><Text value={current.treatment} /></Section>

          {therapy && current.privateNotes !== null && current.privateNotes ? (
            <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 dark:border-amber-900 dark:bg-amber-950/30">
              <h2 className="text-base font-semibold">{t('records.privateNotes')}</h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t('records.privateNotesHint')}</p>
              <div className="mt-3 text-sm text-slate-700 dark:text-slate-200"><Text value={current.privateNotes} /></div>
            </section>
          ) : null}
          {therapy && current.privateNotes === null && current.hasPrivateNotes ? (
            <p className="text-xs text-slate-500">{t('records.privateNotesHidden')}</p>
          ) : null}

          <RecordAddenda record={current} />

          {psychiatric ? (
            <Section title={t('prescriptions.title')}>
              {linked.length === 0 ? (
                <p className="text-slate-500">{t('prescriptions.noneForRecord')}</p>
              ) : (
                <ul className="space-y-2">
                  {linked.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-2">
                      <Link className="font-medium text-teal-700" to={`/app/prescriptions/${item.id}`}>{item.reference}</Link>
                      <span className="text-slate-500">{item.items.map((entry) => entry.drugName).join(', ')}</span>
                      {item.status === 'cancelled' ? <Badge tone="danger">{t('prescriptions.cancelled')}</Badge> : null}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          ) : null}

          <Modal wide open={editing} title={t('records.edit')} onClose={() => setEditing(false)}>
            {editing ? <RecordForm record={current} onDone={() => setEditing(false)} /> : null}
          </Modal>
          <ConfirmDialog
            open={signing}
            title={t('records.signTitle')}
            message={t('records.signMessage')}
            confirmLabel={t('records.sign')}
            cancelLabel={t('common.cancel')}
            onCancel={() => setSigning(false)}
            onConfirm={() =>
              sign.mutate(current.id, {
                onSuccess: () => {
                  setSigning(false)
                  toast.success(t('records.signed'))
                },
                onError: (error) => {
                  setSigning(false)
                  toast.error(getApiErrorMessage(error, t('common.errorMessage')))
                },
              })
            }
          />
          <Modal wide open={prescribing} title={t('prescriptions.add')} onClose={() => setPrescribing(false)}>
            {prescribing ? (
              <PrescriptionForm
                patientId={current.patientId}
                recordId={current.id}
                diagnosis={contentText(t, current.diagnosisKey, current.diagnosis)}
                onDone={(saved) => {
                  setPrescribing(false)
                  if (saved) navigate(`/app/prescriptions/${saved.id}`)
                }}
              />
            ) : null}
          </Modal>
        </div>
      ) : (
        <EmptyState title={t('records.notFound')} description={t('records.notFoundDescription')} />
      )}
    </QueryState>
  )
}
