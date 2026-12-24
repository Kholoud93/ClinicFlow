import { CancelMoneyNote } from '../../appointments/components/CancelMoneyNote.tsx'
import { addDays, differenceInMinutes, format } from 'date-fns'
import { useNow } from '../../../hooks/use-now.ts'
import { CalendarDays, ChevronLeft, ChevronRight, MessageCircle, MoreVertical, Pencil, Plus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { DateField } from '../../../components/ui/DateField.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { Menu, MenuItem } from '../../../components/ui/Menu.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import {
  useAppointmentStatus,
  useCan,
  useCanBook,
  useCancelAppointment,
  useCurrentClinic,
  useDayAppointments,
  useDoctors,
  useIsClinicalRole,
  useMyClinicRole,
  useMyClinicianProfile,
  useSeesOwnOnly,
} from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { AppointmentStatus, DayAppointment } from '../../../types/appointment.types.ts'
import { cn } from '../../../utils/cn.ts'
import { clinicTodayIso, clinicWallNow, wallDate, formatTime, formatVisitDate, parseDateOnly } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'
import { turnIsSoon } from '../../../utils/queue-soon.ts'
import { visitUrl } from '../../../utils/visit-link.ts'
import { VisitTypeBadge } from '../../appointments/components/VisitTypeBadge.tsx'
import { VISIT_TYPE_EDGE } from '../../../utils/visit-type.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'
import { AddPatientModal, BookAppointmentModal, EditAppointmentModal } from './QuickBooking.tsx'

/**
 * What the day view shows: the stored status, plus two for a booked patient who
 * has not been checked in: "late" while their slot is still running, and
 * "missed" once it is over, so the desk can check them in or mark them absent.
 */
type BoardStatus = AppointmentStatus | 'late' | 'missed'

const BOARD_STATUSES: BoardStatus[] = ['pending', 'confirmed', 'arrived', 'in-session', 'completed', 'late', 'missed', 'cancelled', 'no-show']

/** Card and chip colours. Solid fills with white text read the same in light and dark themes. */
const COLORS: Record<BoardStatus, string> = {
  pending: 'bg-[#0284c7]',
  confirmed: 'bg-blue-800',
  arrived: 'bg-[#0d9488]',
  'in-session': 'bg-violet-700',
  completed: 'bg-[#047857]',
  late: 'bg-orange-600',
  missed: 'bg-amber-800',
  cancelled: 'bg-rose-700',
  'no-show': 'bg-slate-600',
}

const CLINICIAN_ROLES = ['doctor', 'psychiatrist', 'therapist']

function minutesSince(value: string | null | undefined, now: Date) {
  return value ? Math.max(differenceInMinutes(now, new Date(value)), 0) : 0
}

const LATE_AFTER_MINUTES = 5

// Read as the server does: a time past 24:00 belongs to the next morning.
const startOf = (item: DayAppointment) => wallDate(item.date, item.time)
/** The end of the slot; a booking without one counts as half an hour. */
const endOf = (item: DayAppointment) => (item.endTime ? wallDate(item.date, item.endTime) : new Date(startOf(item).getTime() + 30 * 60_000))

function boardStatus(item: DayAppointment, now: Date): BoardStatus {
  // A day booked by arrival order has no hour to be late for.
  if (item.byArrival) return item.status
  if (item.status === 'pending' || item.status === 'confirmed') {
    if (now.getTime() >= endOf(item).getTime()) return 'missed'
    if (differenceInMinutes(now, startOf(item)) > LATE_AFTER_MINUTES) return 'late'
  }
  return item.status
}

/** Whether the visit is over and its time has passed, so it can be hidden. */
function isPast(item: DayAppointment, now: Date) {
  const closed = item.status === 'completed' || item.status === 'cancelled' || item.status === 'no-show'
  return closed && endOf(item).getTime() < now.getTime()
}

/**
 * Ticks once a minute so waiting times stay current. `now` is the real time (for check-in
 * and session stamps); `wallNow` is the clinic's clock, compared with the visit's hours.
 */
function AppointmentCard({ item, now, wallNow, canEdit, canFinish }: { item: DayAppointment; now: Date; wallNow: Date; canEdit: boolean; canFinish: boolean }) {
  const { t, i18n } = useTranslation()
  const setStatus = useAppointmentStatus()
  const cancel = useCancelAppointment()
  // A clinician's board holds only their own visits: their name on each card says nothing.
  const ownOnly = useSeesOwnOnly()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [editing, setEditing] = useState(false)
  const status = boardStatus(item, wallNow)
  // The patient can't be here yet for a visit on a later day (the clinic's calendar).
  const laterDay = item.date > format(wallNow, 'yyyy-MM-dd')
  const busy = setStatus.isPending || cancel.isPending

  function move(next: AppointmentStatus, message: string) {
    setStatus.mutate(
      { id: item.id, status: next },
      {
        onSuccess: () => toast.success(t(message, { name: item.patientName })),
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  let progress = ''
  if (status === 'late') progress = t('dayBoard.lateBy', { count: minutesSince(startOf(item).toISOString(), wallNow) })
  if (status === 'missed') progress = t('dayBoard.missedHint')
  if (item.status === 'arrived') {
    const waited = minutesSince(item.arrivedAt, now)
    progress = waited < 1 ? t('dayBoard.justArrived') : t('dayBoard.waiting', { count: waited })
  }
  if (item.status === 'in-session') {
    const inside = minutesSince(item.startedAt, now)
    progress = inside < 1 ? t('dayBoard.justWentIn') : t('dayBoard.inside', { count: inside })
  }
  if (item.status === 'completed' && item.startedAt && item.finishedAt) {
    progress = t('dayBoard.lasted', { count: Math.max(differenceInMinutes(new Date(item.finishedAt), new Date(item.startedAt)), 0) })
  }

  const open = item.status === 'pending' || item.status === 'confirmed'
  const firstName = item.patientName.split(' ')[0] ?? item.patientName
  // Messages to the patient always go out in Arabic, whatever language the desk uses.
  const ar = i18n.getFixedT('ar')
  const queue = item.queue
  const soon = turnIsSoon(queue)
  const link = item.visitToken ? visitUrl(item.visitToken) : ''
  const turnLines = (ask: string) => [
    queue && queue.ahead > 0 ? ar('queue.soonAhead', { count: queue.ahead }) : ar('queue.noneAhead'),
    queue && queue.waitMinutes > 0 ? ar('queue.soonMinutes', { minutes: queue.waitMinutes }) : '',
  ].filter(Boolean).join(' · ') + `\n${ask}`
  let lines: string[] = []
  if (queue?.booked) {
    lines = [
      soon ? ar('queue.soonTitle', { name: firstName, clinician: item.doctorName }) : ar('queue.bookedTitle', { name: firstName, clinician: item.doctorName }),
      turnLines(ar(soon ? 'queue.comeNow' : 'queue.comeEarly')),
      link ? `\n${ar('queue.soonLink', { link })}` : '',
    ]
  } else if (queue && soon) {
    lines = [
      ar('queue.soonTitle', { name: firstName, clinician: item.doctorName }),
      turnLines(ar('queue.soonAsk')),
      link ? `\n${ar('queue.soonLink', { link })}` : '',
    ]
  } else if (queue) {
    lines = [
      queue.ahead === 0 && queue.waitMinutes > 0
        ? ar('queue.messageAtTime', { name: firstName, clinician: item.doctorName, minutes: queue.waitMinutes })
        : queue.ahead === 0
        ? ar('queue.messageNext', { name: firstName, clinician: item.doctorName })
        : ar(queue.waitMinutes > 0 ? 'queue.message' : 'queue.messageNoTime', { name: firstName, clinician: item.doctorName, count: queue.ahead, minutes: queue.waitMinutes }),
      link ? ar('queue.messageLink', { link }) : '',
    ]
  }
  // At the clinic by arrival order: the message tells them the number the desk will call.
  if (item.arrivalNumber && item.status === 'arrived' && lines.length) {
    lines.splice(1, 0, ar('queue.yourNumber', { number: item.arrivalNumber }))
  }
  const queueLink = queue ? whatsappLink(item.patientPhone, lines.filter(Boolean).join('\n')) : null
  const showQueue = Boolean(queue && (item.status === 'arrived' || (queue.booked && (item.status === 'pending' || item.status === 'confirmed'))))

  return (
    <li className={cn('status-label rounded-xl p-3 text-white shadow-sm', COLORS[status], item.visitType ? VISIT_TYPE_EDGE[item.visitType] : '')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {item.arrivalNumber ? (
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-xl font-bold text-slate-900 shadow"
            title={t('dayBoard.arrivalNumber', { number: item.arrivalNumber })}
            aria-label={t('dayBoard.arrivalNumber', { number: item.arrivalNumber })}
          >
            {item.arrivalNumber}
          </span>
        ) : null}
        <div className="min-w-0 flex-1 basis-56">
          <Link to={`/app/patients/${item.patientId}`} className="block truncate text-base font-semibold hover:underline">
            {item.patientFileNumber ? <span className="me-1 text-xs font-normal opacity-80">#{item.patientFileNumber}</span> : null}
            {item.patientName}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {ownOnly ? null : <span className="inline-block rounded-md bg-white/20 px-2 py-0.5 text-xs font-medium">{item.doctorName}</span>}
            {item.serviceName ? <span className="text-xs opacity-80">{item.serviceName}</span> : null}
          </div>
        </div>
        <div className="shrink-0">
          <p className="text-sm font-semibold" dir={item.byArrival ? undefined : 'ltr'}>
            {item.byArrival ? t('appointments.byArrival') : formatTime(item.time, i18n.language)}
            {item.endTime && !item.byArrival ? ` - ${formatTime(item.endTime, i18n.language)}` : ''}
          </p>
          {progress ? <p className="text-xs font-medium opacity-90">{progress}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <VisitTypeBadge type={item.visitType} />
          <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-slate-800">{t(`dayBoard.status.${status}`)}</span>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-md p-1 hover:bg-white/20"
            aria-label={t('dayBoard.openAppointment')}
            title={t('dayBoard.openAppointment')}
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      </div>
      {showQueue && item.queue ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/15 px-2.5 py-1.5">
          <p className="text-xs font-semibold">
            {item.queue.booked ? <span className="me-1.5 rounded bg-white/25 px-1.5 py-0.5 text-[10px] font-bold">{t('queue.notHere')}</span> : null}
            {item.queue.ahead === 0 ? (item.queue.waitMinutes > 0 ? t('queue.atTime', { minutes: item.queue.waitMinutes }) : t('queue.next')) : t(item.queue.waitMinutes > 0 ? 'queue.after' : 'queue.afterNoTime', { count: item.queue.ahead, minutes: item.queue.waitMinutes })}
            {soon ? <span className="ms-1.5 rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">⏰ {t('queue.soon')}</span> : null}
          </p>
          {queueLink ? (
            <a
              href={queueLink}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold',
                soon ? 'animate-pulse bg-amber-400 text-amber-950 hover:bg-amber-300' : 'bg-white text-emerald-700 hover:bg-white/90',
              )}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {t(soon ? 'queue.sendSoon' : 'queue.send')}
            </a>
          ) : null}
        </div>
      ) : null}
      {canEdit && item.status !== 'cancelled' && item.status !== 'no-show' ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {open && !laterDay ? (
            <button type="button" disabled={busy} onClick={() => move('arrived', 'dayBoard.arrivedToast')} className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-white/90 disabled:opacity-60">
              {t('dayBoard.markArrived')}
            </button>
          ) : null}
          {status === 'missed' ? (
            <button type="button" disabled={busy} onClick={() => move('no-show', 'dayBoard.noShowToast')} className="rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30 disabled:opacity-60">
              {t('dayBoard.markNoShow')}
            </button>
          ) : null}
          {item.status === 'arrived' ? (
            <button type="button" disabled={busy} onClick={() => move('in-session', 'dayBoard.startedToast')} className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-white/90 disabled:opacity-60">
              {t('dayBoard.startSession')}
            </button>
          ) : null}
          {item.status === 'in-session' ? (
            <Link to={`/app/patients/${item.patientId}`} className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-violet-800 hover:bg-white/90">
              {t('session.openFile')}
            </Link>
          ) : null}
          {item.status === 'in-session' && canFinish ? (
            <button type="button" disabled={busy} onClick={() => move('completed', 'dayBoard.finishedToast')} className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-white/90 disabled:opacity-60">
              {t('dayBoard.finishSession')}
            </button>
          ) : null}
          {item.status === 'completed' ? (
            <Link to={`/app/appointments/${item.id}`} className="rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">
              {t('dayBoard.billing')}
            </Link>
          ) : null}
          {item.status !== 'completed' && (item.status !== 'in-session' || canFinish) ? (
            <Menu
              label={t('dayBoard.more')}
              trigger={
                <button type="button" disabled={busy} className="ms-auto rounded-lg p-1.5 hover:bg-white/20" aria-label={t('dayBoard.more')}>
                  <MoreVertical className="h-4 w-4" />
                </button>
              }
            >
              {item.status === 'arrived' || item.status === 'in-session' ? (
                <MenuItem onSelect={() => move('confirmed', 'dayBoard.undoneToast')}>{t('dayBoard.undoArrival')}</MenuItem>
              ) : null}
              {/* A no-show only once the visit's time has come. */}
              {open && status !== 'missed' && wallNow.getTime() >= startOf(item).getTime() ? <MenuItem onSelect={() => move('no-show', 'dayBoard.noShowToast')}>{t('dayBoard.markNoShow')}</MenuItem> : null}
              <MenuItem onSelect={() => setConfirmCancel(true)}>
                <span className="text-rose-600">{t('dayBoard.cancel')}</span>
              </MenuItem>
            </Menu>
          ) : null}
        </div>
      ) : null}
      <EditAppointmentModal id={editing ? item.id : ''} onClose={() => setEditing(false)} />
      <ConfirmDialog
        open={confirmCancel}
        title={t('dayBoard.cancelTitle')}
        message={t('dayBoard.cancelMessage', { name: item.patientName })}
        confirmLabel={t('dayBoard.cancel')}
        cancelLabel={t('common.back')}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false)
          cancel.mutate(
            { id: item.id, scope: 'one' },
            {
              onSuccess: () => toast.success(t('dayBoard.cancelledToast', { name: item.patientName })),
              onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
            },
          )
        }}
      >
        {confirmCancel ? <CancelMoneyNote appointmentId={item.id} deposit={item.deposit?.amount} /> : null}
      </ConfirmDialog>
    </li>
  )
}

/**
 * The day's appointments as coloured cards: the front desk checks patients in,
 * clinicians start and finish sessions, and both see each other's changes.
 */
export function DayAppointments() {
  const { t, i18n } = useTranslation()
  const now = useNow()
  const clinic = useCurrentClinic()
  // Visit hours are the clinic's: compared with its clock, not the browser's (as the server does).
  const wallNow = clinicWallNow(clinic.data?.timezone)
  // The clinic's today until a day is picked (null), so it follows the clinic once loaded.
  const today = clinicTodayIso(clinic.data?.timezone)
  const [chosenDate, setDate] = useState<string | null>(null)
  const date = chosenDate ?? today
  const role = useMyClinicRole()
  const me = useMyClinicianProfile()
  const doctors = useDoctors()
  const canEdit = useCan('appointments.edit')
  const canBook = useCanBook()
  const canAddPatient = useCan('patients.edit')
  const [booking, setBooking] = useState(false)
  const [addingPatient, setAddingPatient] = useState(false)
  const canFinish = useIsClinicalRole()
  // A clinician only ever sees their own visits, so they get no clinician filter.
  const ownOnly = useSeesOwnOnly()
  // null means "not chosen yet": a clinician starts on their own list, everyone else on all.
  const [chosenDoctor, setChosenDoctor] = useState<string | null>(null)
  const doctorId = chosenDoctor ?? (role && CLINICIAN_ROLES.includes(role) ? (me.data?.id ?? '') : '')
  const [statuses, setStatuses] = useState<BoardStatus[]>([])
  const [showPast, setShowPast] = useState(true)
  const day = useDayAppointments(date, doctorId || undefined)

  const list = day.data ?? []
  const counts = new Map<BoardStatus, number>()
  for (const item of list) {
    const status = boardStatus(item, wallNow)
    counts.set(status, (counts.get(status) ?? 0) + 1)
  }
  const visible = list.filter(
    (item) => (statuses.length === 0 || statuses.includes(boardStatus(item, wallNow))) && (showPast || !isPast(item, wallNow)),
  )
  const shift = (days: number) => setDate(format(addDays(parseDateOnly(date), days), 'yyyy-MM-dd'))
  const toggle = (status: BoardStatus) =>
    setStatuses((current) => (current.includes(status) ? current.filter((item) => item !== status) : [...current, status]))

  return (
    <section className={cn(cardClass, 'p-4 sm:p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
          <CalendarDays className="h-5 w-5 text-teal-600" />
          {t('dayBoard.title')}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {canBook ? (
            <button type="button" onClick={() => setBooking(true)} className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 dark:text-teal-300">
              <Plus className="h-4 w-4" />
              {t('dayBoard.book')}
            </button>
          ) : null}
          {canAddPatient ? (
            <button type="button" onClick={() => setAddingPatient(true)} className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 dark:text-teal-300">
              <UserPlus className="h-4 w-4" />
              {t('dayBoard.addPatient')}
            </button>
          ) : null}
          <Link to="/app/appointments" className="text-sm font-medium text-teal-700 dark:text-teal-300">
            {t('dashboard.viewAll')}
          </Link>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="icon" aria-label={t('dayBoard.previousDay')} onClick={() => shift(-1)}>
            <ChevronRight className="h-4 w-4 ltr:-scale-x-100" />
          </Button>
          <DateField
            aria-label={t('common.date')}
            className="w-44"
            clearable={false}
            value={date}
            onChange={(event) => {
              if (event.target.value) setDate(event.target.value)
            }}
          />
          <Button variant="secondary" size="icon" aria-label={t('dayBoard.nextDay')} onClick={() => shift(1)}>
            <ChevronLeft className="h-4 w-4 ltr:-scale-x-100" />
          </Button>
          {date !== today ? (
            <Button variant="ghost" onClick={() => setDate(null)}>{t('dayBoard.today')}</Button>
          ) : null}
        </div>
        {ownOnly ? null : <Select
          label={t('dayBoard.doctor')}
          hideLabel
          className="sm:max-w-xs sm:justify-self-end"
          value={doctorId}
          onChange={(event) => setChosenDoctor(event.target.value)}
          options={[
            { value: '', label: t('dayBoard.allDoctors') },
            ...(doctors.data ?? []).filter((doctor) => !doctor.deleted).map((doctor) => ({ value: doctor.id, label: fullName(doctor) })),
          ]}
        />}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {BOARD_STATUSES.map((status) => {
          const active = statuses.includes(status)
          return (
            <button
              key={status}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(status)}
              className={cn(
                'status-label rounded-md px-2 py-1 text-xs font-semibold text-white transition',
                COLORS[status],
                statuses.length > 0 && !active && 'opacity-40',
                active && 'ring-2 ring-slate-900 ring-offset-1 dark:ring-white dark:ring-offset-slate-900',
              )}
            >
              {t(`dayBoard.status.${status}`)} ({counts.get(status) ?? 0})
            </button>
          )
        })}
        <label className="ms-auto flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={showPast} onChange={(event) => setShowPast(event.target.checked)} />
          {t('dayBoard.showPast')}
        </label>
      </div>

      <p className="mt-3 text-sm text-slate-500">
        {formatVisitDate(date, i18n.language)} · {t('dayBoard.count', { count: list.filter((item) => item.status !== 'cancelled').length })}
      </p>

      {day.isLoading ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('common.loading')}</p>
      ) : day.isError ? (
        <div className="py-6 text-center">
          <p className="text-sm text-rose-600">{t('common.errorMessage')}</p>
          <Button variant="secondary" className="mt-2" onClick={() => void day.refetch()}>{t('common.retry')}</Button>
        </div>
      ) : visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('dayBoard.empty')}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {visible.map((item) => (
            <AppointmentCard key={item.id} item={item} now={now} wallNow={wallNow} canEdit={canEdit} canFinish={canFinish} />
          ))}
        </ul>
      )}
      <BookAppointmentModal open={booking} date={date} onClose={() => setBooking(false)} />
      <AddPatientModal open={addingPatient} onClose={() => setAddingPatient(false)} />
    </section>
  )
}

