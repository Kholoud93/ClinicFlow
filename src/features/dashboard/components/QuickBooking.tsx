import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Spinner } from '../../../components/ui/Spinner.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { useAppointment, useAppointments, useCan, useDoctors, usePatients, useServices } from '../../../hooks/use-clinic.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { todayIso } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'
import { AppointmentForm } from '../../appointments/components/AppointmentForm.tsx'
import { PatientForm } from '../../patients/components/PatientForm.tsx'

// The lists the booking form needs load only once it is open.
function BookingForm({ date, patientId, onDone }: { date: string; patientId?: string; onDone: () => void }) {
  const appointments = useAppointments()
  const patients = usePatients()
  const doctors = useDoctors()
  const services = useServices()
  // A patient just added shows up once the list has reloaded.
  if (patientId && !patients.data?.some((item) => item.id === patientId)) return <Spinner />
  return (
    <AppointmentForm
      initialDate={date}
      initialPatientId={patientId}
      patients={patients.data ?? []}
      doctors={doctors.data ?? []}
      services={services.data ?? []}
      appointments={appointments.data ?? []}
      onCancel={onDone}
      onSaved={onDone}
    />
  )
}

/** Books a visit from the dashboard without leaving it. */
export function BookAppointmentModal({ open, date, onClose }: { open: boolean; date: string; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Modal wide open={open} title={t('appointments.add')} onClose={onClose}>
      {open ? <BookingForm date={date} onDone={onClose} /> : null}
    </Modal>
  )
}

/** The pencil on a day-board card: the visit's edit form in a popup, with the patient's file a click away. */
export function EditAppointmentModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Modal wide open={Boolean(id)} title={t('appointments.edit')} onClose={onClose}>
      {id ? <EditAppointmentBody id={id} onDone={onClose} /> : null}
    </Modal>
  )
}

function EditAppointmentBody({ id, onDone }: { id: string; onDone: () => void }) {
  const { t } = useTranslation()
  const appointment = useAppointment(id)
  const appointments = useAppointments()
  const patients = usePatients()
  const doctors = useDoctors()
  const services = useServices()
  const current = appointment.data
  if (!current || !patients.data || !doctors.data || !services.data) return <Spinner />
  const patient = patients.data.find((item) => item.id === current.patientId)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
        <div className="min-w-0">
          <p className="truncate font-semibold">
            {patient?.fileNumber ? <span className="me-1 text-xs font-normal text-slate-500">#{patient.fileNumber}</span> : null}
            {patient ? fullName(patient) : ''}
          </p>
          {patient?.phone ? <p className="text-xs text-slate-500" dir="ltr">{patient.phone}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/app/patients/${current.patientId}`} className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-white dark:border-slate-700 dark:hover:bg-slate-900">{t('session.openFile')}</Link>
          <Link to={`/app/appointments/${current.id}`} className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-white dark:border-slate-700 dark:hover:bg-slate-900">{t('dayBoard.openAppointment')}</Link>
        </div>
      </div>
      <AppointmentForm
        appointment={current}
        patients={patients.data}
        doctors={doctors.data}
        services={services.data}
        appointments={appointments.data ?? []}
        onCancel={onDone}
        onSaved={onDone}
      />
    </div>
  )
}

/**
 * The new-patient form, then an offer to book them a visit right away, then
 * the booking form for them. Lives inside a popup; `onTitle` renames it per step.
 */
export function AddPatientFlow({ onClose, onTitle }: { onClose: () => void; onTitle: (title: string) => void }) {
  const { t } = useTranslation()
  const canBook = useCan('appointments.edit')
  const [added, setAdded] = useState<Patient | null>(null)
  const [booking, setBooking] = useState(false)

  if (added && booking) return <BookingForm date={todayIso()} patientId={added.id} onDone={onClose} />
  if (added) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-700 dark:text-slate-200">{t('patients.bookNow.question', { name: fullName(added) })}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('patients.bookNow.later')}</Button>
          <Button
            onClick={() => {
              setBooking(true)
              onTitle(t('appointments.add'))
            }}
          >
            <CalendarPlus className="h-4 w-4" />
            {t('patients.bookNow.book')}
          </Button>
        </div>
      </div>
    )
  }
  return (
    <PatientForm
      onCancel={onClose}
      onSaved={(saved) => {
        if (!saved || !canBook) {
          onClose()
          return
        }
        setAdded(saved)
        onTitle(t('patients.bookNow.title'))
      }}
    />
  )
}

/** Adds a patient from the dashboard without leaving it. */
export function AddPatientModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const [title, setTitle] = useState('')
  const close = () => {
    setTitle('')
    onClose()
  }
  return (
    <Modal wide open={open} title={title || t('patients.add')} onClose={close}>
      {open ? <AddPatientFlow onClose={close} onTitle={setTitle} /> : null}
    </Modal>
  )
}
