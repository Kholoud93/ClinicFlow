import { differenceInMinutes } from 'date-fns'
import { useNow } from '../../hooks/use-now.ts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button.tsx'
import { Modal } from '../../components/ui/Modal.tsx'
import {
  useAppointment,
  useAppointmentStatus,
  useCan,
  useCanPrescribe,
  useCurrentClinic,
  useIsClinicalRole,
  useMyClinicianProfile,
  usePatientPackages,
  useServices,
} from '../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../lib/api.ts'
import type { Appointment } from '../../types/appointment.types.ts'
import type { SessionPackage } from '../../types/package.types.ts'
import type { MedicalRecord } from '../../types/record.types.ts'
import { contentText } from '../../utils/content.ts'
import { pulsesLeft } from '../../utils/pulses.ts'
import { PulsesCard } from '../appointments/components/PulsesCard.tsx'
import { RecordForm } from '../medical-records/components/RecordForm.tsx'
import { PrescriptionForm } from '../prescriptions/components/PrescriptionForm.tsx'

type SessionPanelProps = {
  visit: Appointment
  records: MedicalRecord[]
  packages: SessionPackage[]
}

/**
 * Shown at the top of a patient's file while they are in session: the
 * clinician writes the visit note, the prescription and the laser pulses,
 * and finishes the session, without leaving the file.
 */
// Someone else (the clinician or the front desk) may finish the session or record
// the pulses from their own screen: the panel checks the visit this often.
const LIVE_MS = 15_000

export function SessionPanel({ visit: initial, records, packages }: SessionPanelProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const clinic = useCurrentClinic().data
  const services = useServices()
  const me = useMyClinicianProfile()
  const canPrescribe = useCanPrescribe()
  const canFinish = useIsClinicalRole()
  const canEdit = useCan('appointments.edit')
  const status = useAppointmentStatus()
  const [writing, setWriting] = useState(false)
  const [prescribing, setPrescribing] = useState(false)
  const now = useNow()
  const live = useAppointment(initial.id, { refetchInterval: LIVE_MS })
  const visit = live.data ?? initial
  const enrollments = usePatientPackages(visit.patientId, { refetchInterval: LIVE_MS })
  const service = services.data?.find((item) => item.id === visit.serviceId)
  const byPulse = (service?.pricePerPulse ?? 0) > 0
  const note = records.find((item) => item.appointmentId === visit.id)
  const minutes = visit.startedAt ? Math.max(differenceInMinutes(now, new Date(visit.startedAt)), 0) : null

  function finish() {
    status.mutate(
      { id: visit.id, status: 'completed' },
      {
        onSuccess: () => toast.success(t('dayBoard.finishedToast')),
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  // Once the session ends elsewhere the panel goes, but not while a note or
  // prescription is being written in it: that work would be lost.
  const ended = visit.status !== 'in-session'
  if (ended && !writing && !prescribing) return null

  return (
    <section className="rounded-2xl border-2 border-violet-300 bg-violet-50 p-4 dark:border-violet-800 dark:bg-violet-950/40">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-base font-bold text-violet-900 dark:text-violet-100">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-500 opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-violet-600" />
            </span>
            {t('session.inSession')}
          </p>
          <p className="mt-0.5 text-sm text-violet-800 dark:text-violet-200">
            {service ? contentText(t, service.nameKey, service.name) : ''}
            {minutes != null ? ` · ${t('session.since', { count: minutes })}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {note ? (
            <Link to={`/app/records/${note.id}`} className="inline-flex items-center rounded-xl bg-violet-700 px-4 py-2 text-sm font-medium text-white hover:bg-violet-800">
              {t('session.openNote')}
            </Link>
          ) : me.data ? (
            <Button onClick={() => setWriting(true)}>{t('session.writeNote')}</Button>
          ) : null}
          {canPrescribe ? <Button variant="secondary" onClick={() => setPrescribing(true)}>{t('prescriptions.add')}</Button> : null}
          <Link to={`/app/appointments/${visit.id}`} className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            {t('session.visitDetails')}
          </Link>
          {canFinish && canEdit && !ended ? (
            <Button variant="secondary" disabled={status.isPending} onClick={finish}>{t('dayBoard.finishSession')}</Button>
          ) : null}
        </div>
      </div>
      {byPulse && service ? (
        <div className="mt-4">
          <PulsesCard
            key={`${visit.id}-${visit.pulses ?? 'none'}`}
            appointment={visit}
            service={service}
            left={pulsesLeft((enrollments.data ?? []).filter((item) => item.patientId === visit.patientId), packages, visit, clinic?.timezone)}
            canEdit={canEdit}
          />
        </div>
      ) : null}
      <Modal wide open={writing} title={t('session.writeNote')} onClose={() => setWriting(false)}>
        {writing ? (
          <RecordForm
            defaultPatientId={visit.patientId}
            defaultDate={visit.date}
            appointmentId={visit.id}
            packageAlreadyUsed={Boolean(visit.patientPackageId)}
            onDone={(saved) => {
              setWriting(false)
              if (saved) toast.success(t('session.noteSaved'))
            }}
          />
        ) : null}
      </Modal>
      <Modal wide open={prescribing} title={t('prescriptions.add')} onClose={() => setPrescribing(false)}>
        {prescribing ? (
          <PrescriptionForm
            patientId={visit.patientId}
            recordId={note?.id}
            diagnosis={note ? contentText(t, note.diagnosisKey, note.diagnosis) : undefined}
            onDone={(saved) => {
              setPrescribing(false)
              if (saved) navigate(`/app/prescriptions/${saved.id}`)
            }}
          />
        ) : null}
      </Modal>
    </section>
  )
}
