import { Printer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import {
  useCancelPrescription,
  useCurrentClinic,
  useDoctors,
  useMyClinicianProfile,
  useMyClinicRole,
  usePadImage,
  usePatients,
  usePrescription,
  usePrescriptionPad,
  useRecord,
} from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { PadSheet } from '../components/PadSheet.tsx'

function age(dateOfBirth: string) {
  if (!dateOfBirth) return null
  const born = new Date(dateOfBirth)
  if (Number.isNaN(born.getTime())) return null
  const now = new Date()
  let years = now.getFullYear() - born.getFullYear()
  if (now < new Date(now.getFullYear(), born.getMonth(), born.getDate())) years -= 1
  return years
}

export function PrescriptionDetailsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const remove = useRecordDelete(() => navigate('/app/prescriptions'))
  const { prescriptionId = '' } = useParams()
  const prescription = usePrescription(prescriptionId)
  const clinic = useCurrentClinic()
  const patients = usePatients()
  const doctors = useDoctors()
  const me = useMyClinicianProfile()
  const cancel = useCancelPrescription()
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const current = prescription.data
  const patient = patients.data?.find((item) => item.id === current?.patientId)
  const prescriber = doctors.data?.find((item) => item.id === current?.doctorId)
  const myRole = useMyClinicRole()
  const oversight = myRole === 'owner' || myRole === 'admin'
  const canCancel = current?.status === 'active' && (oversight || me.data?.id === current.doctorId)
  const canDelete = Boolean(current) && (oversight || (current?.status === 'active' && me.data?.id === current?.doctorId))
  const patientAge = patient ? age(patient.dateOfBirth) : null
  const pad = usePrescriptionPad()
  const padBackground = usePadImage('background', pad.data?.background)
  const padSignature = usePadImage(`signatures/${current?.doctorId ?? ''}`, current ? pad.data?.signatures[current.doctorId] : null)
  const record = useRecord(current?.recordId ?? '', Boolean(pad.data?.background) && !current?.diagnosis)

  function confirmCancel() {
    if (!current) return
    cancel.mutate(
      { id: current.id, reason },
      {
        onSuccess: () => {
          toast.success(t('prescriptions.cancelledToast'))
          setCancelling(false)
          void prescription.refetch()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <QueryState isLoading={prescription.isLoading || patients.isLoading || doctors.isLoading} isError={prescription.isError} onRetry={() => void prescription.refetch()}>
      {current ? (
        <div className="space-y-6">
          <div className="print:hidden">
            <Breadcrumbs items={[{ label: t('prescriptions.title'), to: '/app/prescriptions' }, { label: current.reference }]} />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
            {current.recordId ? <Link className="me-auto text-sm font-medium text-teal-700" to={`/app/records/${current.recordId}`}>{t('prescriptions.openRecord')}</Link> : null}
            {canCancel ? <Button variant="secondary" onClick={() => setCancelling(true)}>{t('prescriptions.cancel')}</Button> : null}
            {canDelete && current ? <RecordActions onDelete={() => remove(`/prescriptions/${current.id}`)} /> : null}
            <Button onClick={() => window.print()} disabled={current.status === 'cancelled'}>
              <Printer className="size-4" aria-hidden />
              {t('prescriptions.print')}
            </Button>
          </div>

          {current.status === 'cancelled' ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 print:hidden dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
              {t('prescriptions.cancelledBanner', { date: current.cancelledAt ? formatDate(current.cancelledAt.slice(0, 10), i18n.language) : '' })}
              {current.cancelReason ? ` ${current.cancelReason}` : ''}
            </div>
          ) : null}

          {/* The printable sheet. Everything else on the page is hidden when printing. */}
          {padBackground && pad.data ? (
            <PadSheet
              id="printable-prescription"
              background={padBackground}
              layout={pad.data.layout}
              signature={padSignature || undefined}
              values={{
                name: findName(patients.data, current.patientId),
                date: formatDate(current.date, 'en'),
                diagnosis: current.diagnosis || record.data?.diagnosis || '',
                notes: current.notes,
                items: current.items,
              }}
            />
          ) : (
          <article id="printable-prescription" className={cn(cardClass, 'mx-auto max-w-3xl space-y-6 p-6 sm:p-8 print:max-w-none print:border-0 print:shadow-none')}>
            <header className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between dark:border-slate-700">
              <div>
                <h1 className="text-xl font-semibold">{clinic.data?.name}</h1>
                <p className="text-sm text-slate-500">{[clinic.data?.address, clinic.data?.city].filter(Boolean).join(', ')}</p>
                <p className="text-sm text-slate-500"><span dir="ltr">{clinic.data?.phone}</span></p>
              </div>
              <div className="text-sm sm:text-end">
                <p className="font-mono">{current.reference}</p>
                <p>{formatDate(current.date, i18n.language)}</p>
                {current.status === 'cancelled' ? <Badge tone="danger">{t('prescriptions.cancelled')}</Badge> : null}
              </div>
            </header>

            <section className="grid gap-2 text-sm sm:grid-cols-2">
              <p><span className="text-slate-500">{t('common.patient')}: </span><span className="font-medium">{findName(patients.data, current.patientId)}</span></p>
              {patientAge !== null ? <p><span className="text-slate-500">{t('prescriptions.age')}: </span>{patientAge}</p> : null}
              <p><span className="text-slate-500">{t('prescriptions.prescriber')}: </span>{prescriber ? findName(doctors.data, prescriber.id) : ''}</p>
              {current.diagnosis ? <p className="sm:col-span-2"><span className="text-slate-500">{t('prescriptions.diagnosis')}: </span><span dir="auto">{current.diagnosis}</span></p> : null}
            </section>

            <section>
              <p className="text-3xl font-semibold text-teal-700" aria-hidden>℞</p>
              <ol className="mt-3 space-y-4">
                {current.items.map((item, index) => (
                  <li key={`${item.drugName}-${index}`} className="border-b border-dashed border-slate-200 pb-3 last:border-0 dark:border-slate-700">
                    <p dir="auto" className="font-semibold">
                      {index + 1}. {item.drugName} {item.strength} {item.form ? <span className="font-normal text-slate-500">({item.form})</span> : null}
                    </p>
                    <p dir="auto" className="mt-1 text-sm">{[item.dose, item.frequency, item.duration].filter(Boolean).join(' · ')}</p>
                    {item.instructions ? <p dir="auto" className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.instructions}</p> : null}
                  </li>
                ))}
              </ol>
            </section>

            {current.notes ? <p dir="auto" className="whitespace-pre-line text-sm">{current.notes}</p> : null}

            <footer className="flex justify-end pt-8">
              <div className="w-56 border-t border-slate-400 pt-2 text-center text-sm text-slate-500">{t('prescriptions.signature')}</div>
            </footer>
          </article>
          )}

          <Modal open={cancelling} title={t('prescriptions.cancel')} onClose={() => setCancelling(false)}>
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">{t('prescriptions.cancelHint')}</p>
              <Textarea label={t('prescriptions.cancelReason')} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setCancelling(false)}>{t('common.back')}</Button>
                <Button onClick={confirmCancel} disabled={cancel.isPending}>{t('prescriptions.confirmCancel')}</Button>
              </div>
            </div>
          </Modal>
        </div>
      ) : (
        <EmptyState title={t('prescriptions.notFound')} description={t('prescriptions.notFoundDescription')} />
      )}
    </QueryState>
  )
}
