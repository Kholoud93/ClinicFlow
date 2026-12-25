import { CancelMoneyNote } from '../components/CancelMoneyNote.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { useAestheticClinic } from '../../../hooks/use-specialty-tools.ts'
import { isAxiosError } from 'axios'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { DepositLine } from '../components/DepositCard.tsx'
import { useAppointment, useAppointmentStatus, useCanDelete, useAppointments, useCancelAppointment, useCurrentClinic, useDoctors, useCan, useIsClinicalRole, useMyClinicianProfile, usePackages, usePatientPackages, usePatientRecords, usePatients, useServices } from '../../../hooks/use-clinic.ts'
import { useContracts } from '../../../hooks/use-contracts.ts'
import type { AppointmentStatus } from '../../../types/appointment.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { clinicTodayIso, clinicWallNow, formatDate, formatMoney, wallDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { RiskFlagBadge } from '../../patients/components/RiskFlagBadge.tsx'
import { VisitTypeBadge } from '../components/VisitTypeBadge.tsx'
import { SpecialDiscountBadge } from '../../patients/components/SpecialDiscountPanel.tsx'
import { RecordForm } from '../../medical-records/components/RecordForm.tsx'
import { AppointmentBillingCard } from '../components/AppointmentBillingCard.tsx'
import { AppointmentCancellationCard } from '../components/AppointmentCancellationCard.tsx'
import { AppointmentForm } from '../components/AppointmentForm.tsx'
import { cancellationWhatsappLink } from '../utils/cancellation-whatsapp.ts'
import { AppointmentReminderCard } from '../components/AppointmentReminderCard.tsx'
import { arabicDoctorName } from '../../../utils/patient-text.ts'
import { FollowUpCard } from '../components/FollowUpCard.tsx'
import { PulsesCard } from '../components/PulsesCard.tsx'
import { pulseCharge, pulsesLeft } from '../../../utils/pulses.ts'
import { visitWhen } from '../../../utils/visit-when.ts'

const actions: Array<{ status: AppointmentStatus; label: string }> = [
  { status: 'pending', label: 'appointments.markPending' },
  { status: 'confirmed', label: 'appointments.markConfirmed' },
  { status: 'arrived', label: 'appointments.markArrived' },
  { status: 'in-session', label: 'appointments.markInSession' },
  { status: 'completed', label: 'appointments.markCompleted' },
  { status: 'cancelled', label: 'appointments.markCancelled' },
  { status: 'no-show', label: 'appointments.markNoShow' },
]

// Once the patient is here, going back to booked or waiting (or calling it a no-show) makes no sense;
// an arrival marked by mistake is undone back to confirmed.
const hiddenAfter: Partial<Record<AppointmentStatus, AppointmentStatus[]>> = {
  arrived: ['pending', 'no-show'],
  'in-session': ['pending', 'confirmed', 'no-show'],
  // A finished visit isn't cancelled; one finished by mistake goes back to in session first.
  completed: ['pending', 'confirmed', 'arrived', 'no-show', 'cancelled'],
}

export function AppointmentDetailsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const remove = useRecordDelete(() => navigate('/app/appointments'))
  const canDelete = useCanDelete('appointments')
  const canEditAppointment = useCan('appointments.edit')
  const canFinish = useIsClinicalRole()
  const { appointmentId = '' } = useParams()
  const appointment = useAppointment(appointmentId)
  const appointments = useAppointments()
  const patients = usePatients()
  const doctors = useDoctors()
  const services = useServices()
  const records = usePatientRecords(appointment.data?.patientId)
  const packages = usePackages()
  const contracts = useContracts()
  const updateStatus = useAppointmentStatus()
  const [editing, setEditing] = useState(false)
  const [writing, setWriting] = useState(false)
  const [cancellingSeries, setCancellingSeries] = useState(false)
  // Right after a cancellation, offer to tell the patient on WhatsApp.
  const [justCancelled, setJustCancelled] = useState(false)
  const clinic = useCurrentClinic().data
  const cancelAppointment = useCancelAppointment()
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  // Aesthetic clinics can mark a visit on a later day as here or done, after a warning.
  const aesthetic = useAestheticClinic()
  const [earlyStatus, setEarlyStatus] = useState<AppointmentStatus | null>(null)
  const canBill = useCan('billing.edit')
  const isLoading = appointment.isLoading || patients.isLoading || doctors.isLoading || services.isLoading || appointments.isLoading
  const isError = appointment.isError || patients.isError || doctors.isError || services.isError || appointments.isError
  const current = appointment.data
  // A visit still to come can't be a no-show yet.
  // Read as the server does: a time past 24:00 is the next morning.
  const visitAhead = current ? wallDate(current.date, current.time).getTime() > clinicWallNow(clinic?.timezone).getTime() : false
  // A visit on a later day can't have the patient here, in session or done yet.
  const dayAhead = current ? current.date > clinicTodayIso(clinic?.timezone) : false
  const enrollments = usePatientPackages(current?.patientId)
  const service = services.data?.find((item) => item.id === current?.serviceId)
  const me = useMyClinicianProfile()
  const linkedNote = records.isSuccess ? (records.data ?? []).find((item) => item.appointmentId === current?.id) : undefined
  const coveredEnrollment = (enrollments.data ?? []).find((item) => {
    if (current?.patientPackageId) return item.id === current.patientPackageId
    if (!current || current.status === 'completed' || current.status === 'cancelled' || current.status === 'no-show') return false
    const pack = packages.data?.find((entry) => entry.id === item.packageId)
    if (!pack || item.unit === 'pulses' || item.status !== 'active' || item.sessionsUsed >= item.sessionsTotal) return false
    // Same rule as the server: a package tied to services covers those services; one without, therapy sessions.
    return pack.serviceIds.length ? pack.serviceIds.includes(current.serviceId) : pack.department === 'therapy' && current.department === 'therapy'
  })
  // A laser service charged by the pulse: the visit records its pulses (PulsesCard).
  const byPulse = (service?.pricePerPulse ?? 0) > 0
  const currentPatient = patients.data?.find((item) => item.id === current?.patientId)
  const justCancelledLink = current ? cancellationWhatsappLink(i18n.getFixedT('ar'), current, currentPatient, clinic) : null
  // A visit a contract pays for doesn't use the patient's package (backend drawPackageSession).
  const coveredName = current?.contractId ? undefined : packages.data?.find((item) => item.id === coveredEnrollment?.packageId)?.name
  const contract = (contracts.data ?? []).find((item) => item.id === current?.contractId)

  function cancelSeries(scope: 'one' | 'following') {
    if (!current) return
    cancelAppointment.mutate(
      { id: current.id, scope },
      {
        onSuccess: (result) => {
          setCancellingSeries(false)
          if (result.cancelled > 0) toast.success(t('appointments.seriesCancelled', { count: result.cancelled }))
          if (result.kept > 0) toast.warning(t('appointments.seriesKept', { count: result.kept }))
          if (result.cancelled > 0) setJustCancelled(true)
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  function changeStatus(status: AppointmentStatus) {
    if (!current) return
    if (status === 'cancelled' && current.seriesId) {
      setCancellingSeries(true)
      return
    }
    if (status === 'cancelled' && !confirmingCancel) {
      setConfirmingCancel(true)
      return
    }
    if (dayAhead && ['arrived', 'in-session', 'completed'].includes(status) && earlyStatus !== status) {
      setEarlyStatus(status)
      return
    }
    setEarlyStatus(null)
    setConfirmingCancel(false)
    updateStatus.mutate(
      { id: current.id, status },
      {
        onSuccess: () => {
          toast.success(t('appointments.statusUpdated'))
          if (status === 'cancelled') setJustCancelled(true)
        },
        onError: (error) =>
          toast.error(
            isAxiosError(error) && error.response?.status === 409
              ? t('appointments.restoreSlotTaken')
              : t('common.errorMessage'),
          ),
      },
    )
  }

  return (
    <QueryState isLoading={isLoading} isError={isError} onRetry={() => void appointment.refetch()}>
      {current ? (
        <div className="space-y-6">
          <Breadcrumbs items={[{ label: t('nav.appointments'), to: '/app/appointments' }, { label: findName(patients.data, current.patientId) }]} />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
                <Link to={`/app/patients/${current.patientId}`} className="hover:underline">{findName(patients.data, current.patientId)}</Link>
                <RiskFlagBadge level={patients.data?.find((item) => item.id === current.patientId)?.riskFlag.level ?? 'none'} />
                <VisitTypeBadge type={current.visitType} />
                <SpecialDiscountBadge discount={patients.data?.find((item) => item.id === current.patientId)?.specialDiscount} withNote />
              </h1>
              <p className="mt-1 text-sm text-slate-500">{visitWhen(t, current, i18n.language)}</p>
            </div>
            <RecordActions onEdit={canEditAppointment ? () => setEditing(true) : undefined} onDelete={canDelete ? () => remove(`/appointments/${current.id}`) : undefined} />
          </div>
          <section className={cn(cardClass, 'grid gap-4 p-5 sm:grid-cols-2')}>
            <p><span className="block text-xs text-slate-500">{t('common.doctor')}</span>{findName(doctors.data, current.doctorId)}</p>
            <p><span className="block text-xs text-slate-500">{t('common.service')}</span>{service ? contentText(t, service.nameKey, service.name) : ''}</p>
            <p>
              <span className="block text-xs text-slate-500">{t('common.price')}</span>
              {current.patientPackageId ? t('appointments.covered') : coveredName ? t('appointments.willUsePackage', { name: coveredName }) : service ? formatMoney(service.price, i18n.language, service.currency) : ''}
            </p>
            <p className="flex flex-col gap-2"><span className="text-xs text-slate-500">{t('common.status')}</span><span><StatusBadge status={current.status} /></span></p>
            <p className="flex flex-col gap-2"><span className="text-xs text-slate-500">{t('common.source')}</span><span><StatusBadge status={current.source} /></span></p>
            <p>
              <span className="block text-xs text-slate-500">{t('appointments.mode')}</span>
              {t(`appointments.modes.${current.mode}`)}
              {current.mode === 'online' ? (
                current.meetingUrl ? (
                  <a className="ms-2 font-medium text-teal-700" href={current.meetingUrl} target="_blank" rel="noreferrer">{t('appointments.joinSession')}</a>
                ) : (
                  <span className="ms-2 text-xs text-amber-700">{t('appointments.noMeetingUrl')}</span>
                )
              ) : null}
            </p>
            <p>
              <span className="block text-xs text-slate-500">{t('contracts.payer')}</span>
              {current.contractId ? <bdi>{contract?.name ?? t('contracts.title')}</bdi> : t('contracts.cash')}
              {current.approvalNumber ? <span className="ms-2 text-xs text-slate-500">{t('contracts.approvalNumber')}: <span dir="ltr">{current.approvalNumber}</span></span> : null}
            </p>
            {current.contractId || service?.currency === 'USD' || ((coveredName || current.status === 'completed' || current.status === 'no-show') && !current.deposit) ? null : <DepositLine appointment={current} canEdit={canBill && current.status !== 'cancelled'} />}
            {current.seriesId ? (
              <p><span className="block text-xs text-slate-500">{t('appointments.repeat')}</span>{t('appointments.partOfSeries')}</p>
            ) : null}
            <p className="sm:col-span-2"><span className="block text-xs text-slate-500">{t('appointments.reason')}</span>{contentText(t, current.reasonKey, current.reason)}</p>
          </section>
          <div className="flex flex-wrap gap-2">
            {(canFinish || (current.status !== 'in-session' && current.status !== 'completed') ? actions : []).filter((action) => action.status !== current.status && !hiddenAfter[current.status]?.includes(action.status) && (canFinish || action.status !== 'completed') && (action.status !== 'no-show' || !visitAhead) && (!dayAhead || aesthetic || !['arrived', 'in-session', 'completed'].includes(action.status))).map((action) => (
              <Button key={action.status} variant="secondary" disabled={updateStatus.isPending} onClick={() => changeStatus(action.status)}>
                {t(current.status === 'arrived' && action.status === 'confirmed' ? 'appointments.undoArrival' : action.label)}
              </Button>
            ))}
            {/* The visit's own note, for every specialty: written by its clinician once the patient is in. */}
            {(current.status === 'in-session' || current.status === 'completed') && records.isSuccess ? (
              linkedNote ? (
                <Link className="inline-flex items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white" to={`/app/records/${linkedNote.id}`}>{t('appointments.openSessionNote')}</Link>
              ) : me.data?.id === current.doctorId ? (
                <Button onClick={() => setWriting(true)}>{t('appointments.writeSessionNote')}</Button>
              ) : null
            ) : null}
          </div>
          {current.status === 'pending' || current.status === 'confirmed' ? (
            <AppointmentReminderCard
              appointment={current}
              patient={patients.data?.find((item) => item.id === current.patientId)}
              clinician={arabicDoctorName(doctors.data, current.doctorId, findName(doctors.data, current.doctorId))}
            />
          ) : null}
          {current.status !== 'cancelled' && current.status !== 'no-show' && (canEditAppointment || current.followUpOn) ? (
            <FollowUpCard appointment={current} canEdit={canEditAppointment} />
          ) : null}
          {current.status === 'cancelled' ? (
            <AppointmentCancellationCard
              appointment={current}
              patient={patients.data?.find((item) => item.id === current.patientId)}
            />
          ) : null}
          {byPulse && service ? (
            <PulsesCard
              key={`${current.id}-${current.pulses ?? 'none'}`}
              appointment={current}
              service={service}
              left={pulsesLeft(enrollments.data ?? [], packages.data ?? [], current, clinic?.timezone)}
              canEdit={canEditAppointment}
            />
          ) : null}
          {canBill ? (
            <AppointmentBillingCard
              appointment={current}
              fromPackage={Boolean(coveredName)}
              price={byPulse && service ? (current.pulses == null ? undefined : pulseCharge(service, current).amount) : coveredName ? undefined : service?.price}
              currency={service?.currency ?? 'EGP'}
              byPulse={byPulse}
            />
          ) : null}
          <ConfirmDialog
            open={earlyStatus !== null}
            title={t('appointments.earlyTitle')}
            message={t('appointments.earlyMessage', { date: formatDate(current.date, i18n.language) })}
            confirmLabel={t('appointments.earlyConfirm')}
            cancelLabel={t('common.back')}
            onCancel={() => setEarlyStatus(null)}
            onConfirm={() => earlyStatus && changeStatus(earlyStatus)}
          />
          <ConfirmDialog
            open={confirmingCancel}
            title={t('dayBoard.cancelTitle')}
            message={t('dayBoard.cancelMessage', { name: findName(patients.data, current.patientId) })}
            confirmLabel={t('dayBoard.cancel')}
            cancelLabel={t('common.back')}
            onCancel={() => setConfirmingCancel(false)}
            onConfirm={() => changeStatus('cancelled')}
          >
            {confirmingCancel ? <CancelMoneyNote appointmentId={current.id} deposit={current.deposit?.amount} /> : null}
          </ConfirmDialog>
          <Modal open={cancellingSeries} title={t('appointments.cancelSeriesTitle')} onClose={() => setCancellingSeries(false)}>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('appointments.cancelSeriesMessage')}</p>
            {cancellingSeries ? <div className="mt-4"><CancelMoneyNote appointmentId={current.id} deposit={current.deposit?.amount} /></div> : null}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setCancellingSeries(false)}>{t('common.back')}</Button>
              <Button variant="secondary" disabled={cancelAppointment.isPending} onClick={() => cancelSeries('one')}>{t('appointments.cancelOnlyThis')}</Button>
              <Button variant="danger" disabled={cancelAppointment.isPending} onClick={() => cancelSeries('following')}>{t('appointments.cancelThisAndFollowing')}</Button>
            </div>
          </Modal>
          {justCancelledLink ? (
            <Modal open={justCancelled} title={t('appointments.cancellation.doneTitle')} onClose={() => setJustCancelled(false)}>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {clinic?.reminders.cancellationEmail && currentPatient?.email
                  ? t('appointments.cancellation.doneEmailed')
                  : t('appointments.cancellation.doneNoEmail')}
              </p>
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => setJustCancelled(false)}>{t('appointments.cancellation.later')}</Button>
                <a
                  className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                  href={justCancelledLink}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setJustCancelled(false)}
                >
                  {t('appointments.cancellation.whatsapp')}
                </a>
              </div>
            </Modal>
          ) : null}
          <Modal wide open={writing} title={t('appointments.writeSessionNote')} onClose={() => setWriting(false)}>
            {writing ? (
              <RecordForm
                defaultPatientId={current.patientId}
                defaultDate={current.date}
                appointmentId={current.id}
                packageAlreadyUsed={Boolean(current.patientPackageId)}
                onDone={(saved) => {
                  setWriting(false)
                  if (saved) navigate(`/app/records/${saved.id}`)
                }}
              />
            ) : null}
          </Modal>
          <Modal wide open={editing} title={t('appointments.edit')} onClose={() => setEditing(false)}>
            {editing ? (
              <AppointmentForm
                appointment={current}
                patients={patients.data ?? []}
                doctors={doctors.data ?? []}
                services={services.data ?? []}
                appointments={appointments.data ?? []}
                onCancel={() => setEditing(false)}
                onSaved={() => setEditing(false)}
              />
            ) : null}
          </Modal>
        </div>
      ) : (
        <EmptyState title={t('appointments.notFound')} description={t('appointments.notFoundDescription')} />
      )}
    </QueryState>
  )
}
