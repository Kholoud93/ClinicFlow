import { differenceInYears } from 'date-fns'
import { CalendarDays, CalendarPlus, Check, FileText, MessageCircle, Pencil } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Spinner } from '../../../components/ui/Spinner.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { useAppointment, useAppointmentStatus, useAppointments, useCan, useCanBook, useDoctors, useIsClinicalRole, usePatients, useServices } from '../../../hooks/use-clinic.ts'
import { toast } from 'sonner'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { AppointmentStatus } from '../../../types/appointment.types.ts'
import { cn } from '../../../utils/cn.ts'
import { contentText } from '../../../utils/content.ts'
import { formatVisitDate, parseDateOnly } from '../../../utils/formatDate.ts'
import { visitHour } from '../../../utils/visit-when.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'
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

const statusSteps: AppointmentStatus[] = ['pending', 'confirmed', 'arrived', 'in-session', 'completed', 'cancelled', 'no-show']

const statusTone: Record<AppointmentStatus, string> = {
  pending: 'bg-amber-100 text-amber-900 ring-amber-300',
  confirmed: 'bg-sky-100 text-sky-900 ring-sky-300',
  arrived: 'bg-teal-100 text-teal-900 ring-teal-300',
  'in-session': 'bg-violet-100 text-violet-900 ring-violet-300',
  completed: 'bg-emerald-100 text-emerald-900 ring-emerald-300',
  cancelled: 'bg-rose-100 text-rose-900 ring-rose-300',
  'no-show': 'bg-slate-200 text-slate-800 ring-slate-300',
}

/** The visit at a glance, like a desk card: actions on top, the details as a table, the status steps below. */
function EditAppointmentBody({ id, onDone }: { id: string; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const appointment = useAppointment(id)
  const appointments = useAppointments()
  const patients = usePatients()
  const doctors = useDoctors()
  const services = useServices()
  const setStatus = useAppointmentStatus()
  const canFinish = useIsClinicalRole()
  const canEdit = useCan('appointments.edit')
  const canBook = useCanBook()
  const [view, setView] = useState<'card' | 'edit' | 'book'>('card')
  const current = appointment.data
  if (!current || !patients.data || !doctors.data || !services.data) return <Spinner />
  const patient = patients.data.find((item) => item.id === current.patientId)
  const doctor = doctors.data.find((item) => item.id === current.doctorId)
  const service = services.data.find((item) => item.id === current.serviceId)

  if (view === 'book') return <BookingForm date={todayIso()} patientId={current.patientId} onDone={onDone} />
  if (view === 'edit') {
    return (
      <AppointmentForm
        appointment={current}
        patients={patients.data}
        doctors={doctors.data}
        services={services.data}
        appointments={appointments.data ?? []}
        onCancel={() => setView('card')}
        onSaved={onDone}
      />
    )
  }

  const age = patient?.dateOfBirth ? differenceInYears(new Date(), parseDateOnly(patient.dateOfBirth)) : null
  const chat = patient?.phone ? whatsappLink(patient.phone, '') : null
  const rows: Array<[string, ReactNode]> = [
    [t('common.patient'), patient ? fullName(patient) : ''],
    [t('patients.fileNumber'), patient?.fileNumber ? `#${patient.fileNumber}` : ''],
    [t('common.phone'), patient?.phone ? <bdi dir="ltr">{patient.phone}</bdi> : ''],
    [t('common.doctor'), doctor ? fullName(doctor) : ''],
    [t('common.date'), formatVisitDate(current.date, i18n.language)],
    [t('common.time'), visitHour(t, current, i18n.language)],
    [t('common.service'), service ? contentText(t, service.nameKey, service.name) : ''],
    [t('appointments.mode'), t(`appointments.modes.${current.mode}`)],
    [t('visitTypes.label'), current.visitType ? t(`visitTypes.types.${current.visitType}`) : ''],
    [t('dayBoard.age'), age !== null && age >= 0 ? t('dayBoard.years', { count: age }) : ''],
    [t('appointments.reason'), contentText(t, current.reasonKey, current.reason)],
  ]
  // Reception doesn't take a visit into or out of the session room.
  const locked = !canFinish && (current.status === 'in-session' || current.status === 'completed')
  const action = 'inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-teal-800'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {canEdit ? (
          <button type="button" className={action} onClick={() => setView('edit')}>
            <Pencil className="h-4 w-4" aria-hidden />{t('common.edit')}
          </button>
        ) : null}
        <Link to={`/app/patients/${current.patientId}`} className={action}><FileText className="h-4 w-4" aria-hidden />{t('session.openFile')}</Link>
        <Link to={`/app/appointments/${current.id}`} className={action}><CalendarDays className="h-4 w-4" aria-hidden />{t('dayBoard.openAppointment')}</Link>
        {chat ? (
          <a href={chat} target="_blank" rel="noreferrer" className={action}><MessageCircle className="h-4 w-4" aria-hidden />{t('dayBoard.whatsapp')}</a>
        ) : null}
        {canBook ? (
          <button type="button" className={action} onClick={() => setView('book')}>
            <CalendarPlus className="h-4 w-4" aria-hidden />{t('dayBoard.newVisit')}
          </button>
        ) : null}
      </div>
      <dl className="grid overflow-hidden rounded-xl border border-slate-200 text-sm sm:grid-cols-2 dark:border-slate-700">
        {rows.filter(([, value]) => value !== '').map(([label, value]) => (
          <div key={label} className="grid grid-cols-[7rem_1fr] border-b border-slate-200 dark:border-slate-700">
            <dt className="bg-teal-700 px-3 py-2 font-semibold text-white">{label}</dt>
            <dd className="min-w-0 break-words bg-white px-3 py-2 text-slate-900 dark:bg-slate-900 dark:text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        {statusSteps.filter((status) => canFinish || (status !== 'in-session' && status !== 'completed') || status === current.status).map((status) => {
          const active = status === current.status
          return (
            <button
              key={status}
              type="button"
              disabled={active || locked || !canEdit || setStatus.isPending}
              aria-pressed={active}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition disabled:cursor-default',
                statusTone[status],
                active ? 'ring-2 ring-offset-1' : 'opacity-70 hover:opacity-100',
              )}
              onClick={() => {
                // A cancelled series visit asks which sessions go: that lives on the visit page.
                if (status === 'cancelled' && current.seriesId) {
                  window.location.assign(`/app/appointments/${current.id}`)
                  return
                }
                setStatus.mutate(
                  { id: current.id, status },
                  {
                    onSuccess: () => toast.success(t('appointments.statusUpdated')),
                    onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
                  },
                )
              }}
            >
              {active ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
              {t(`status.${status}`)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * The new-patient form, then an offer to book them a visit right away, then
 * the booking form for them. Lives inside a popup; `onTitle` renames it per step.
 */
export function AddPatientFlow({ onClose, onTitle }: { onClose: () => void; onTitle: (title: string) => void }) {
  const { t } = useTranslation()
  const canBook = useCanBook()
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
