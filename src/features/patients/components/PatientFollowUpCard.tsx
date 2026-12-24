import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { ar, enUS } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, FilePlus2, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { cardClass, controlClass } from '../../../components/ui/styles.ts'
import { useCanPrescribe, useMyClinicianProfile, usePrescriptions, useQuickRecord, useUpdateRecordNotes } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { MedicalRecord } from '../../../types/record.types.ts'
import type { Prescription } from '../../../types/prescription.types.ts'
import { PrescriptionForm } from '../../prescriptions/components/PrescriptionForm.tsx'
import { SessionPrescriptions } from './SessionPrescriptions.tsx'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatTime, isoDate, todayIso } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { contentText } from '../../../utils/content.ts'

type FollowUpType = 'psychiatric-follow-up' | 'therapy-session'

const TRACKS: Array<{ type: FollowUpType; department: string }> = [
  { type: 'psychiatric-follow-up', department: 'psychiatry' },
  { type: 'therapy-session', department: 'therapy' },
]

const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

type Props = {
  patientId: string
  records: MedicalRecord[]
  appointments: Appointment[]
  doctors: Doctor[]
}

/** A short weekday name: Arabic names lose the «ال» they all start with. */
function weekdayLabel(name: string, language: string) {
  if (language.startsWith('ar')) return name.replace(/^ال/, '')
  return name.slice(0, 2)
}

/** Month view: dark days have a session note, lighter days have an appointment. */
function MiniCalendar({
  sessions,
  appointments,
  selected,
  onSelect,
}: {
  sessions: Set<string>
  appointments: Set<string>
  selected: string
  onSelect: (date: string) => void
}) {
  const { t, i18n } = useTranslation()
  const [cursor, setCursor] = useState(() => (selected ? parseISO(selected) : new Date()))
  const locale = i18n.language.startsWith('ar') ? ar : enUS
  const weekStartsOn = locale.options?.weekStartsOn ?? 0
  const orderedDays = [...dayKeys.slice(weekStartsOn), ...dayKeys.slice(0, weekStartsOn)]
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(cursor), { weekStartsOn }),
    end: endOfWeek(endOfMonth(cursor), { weekStartsOn }),
  })
  const monthLabel = new Intl.DateTimeFormat(i18n.language.startsWith('ar') ? 'ar' : 'en', { month: 'long', year: 'numeric' }).format(cursor)
  const today = todayIso()

  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label={t('common.previous')} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setCursor(addMonths(cursor, -1))}>
          <ChevronRight className="h-4 w-4 ltr:rotate-180" />
        </button>
        <span className="text-sm font-semibold">{monthLabel}</span>
        <button type="button" aria-label={t('common.next')} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setCursor(addMonths(cursor, 1))}>
          <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[10px] text-slate-500">
        {orderedDays.map((day) => <div key={day} className="truncate px-px py-1">{weekdayLabel(t(`days.${day}`), i18n.language)}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const key = isoDate(day)
          const hasSession = sessions.has(key)
          const hasAppointment = appointments.has(key)
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              className={cn(
                'aspect-square rounded-lg text-xs',
                day.getMonth() !== cursor.getMonth() && 'opacity-40',
                hasSession && 'bg-teal-700 font-semibold text-white',
                !hasSession && hasAppointment && 'bg-teal-200 font-semibold text-teal-950 dark:bg-teal-800 dark:text-teal-50',
                !hasSession && !hasAppointment && 'hover:bg-slate-100 dark:hover:bg-slate-800',
                key === today && !hasSession && 'font-bold text-teal-700 dark:text-teal-300',
                selected === key && 'outline-2 outline-offset-1 outline-amber-500',
              )}
            >
              {day.getDate()}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-teal-700" />{t('followUp.legendSession')}</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-teal-200 dark:bg-teal-800" />{t('followUp.legendAppointment')}</span>
      </div>
    </div>
  )
}

function SessionCard({ record, index, doctors, highlighted, prescriptions, canPrescribe }: { record: MedicalRecord; index: number; doctors: Doctor[]; highlighted: boolean; prescriptions: Prescription[]; canPrescribe: boolean }) {
  const { t, i18n } = useTranslation()
  const [prescribing, setPrescribing] = useState(false)
  const update = useUpdateRecordNotes()
  const [notes, setNotes] = useState(record.notes)
  const ref = useRef<HTMLElement>(null)
  const editable = record.permissions.canEdit && record.status !== 'signed'

  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlighted])

  return (
    <article
      ref={ref}
      data-dirty-scope
      className={cn(
        'rounded-xl border p-3 transition-colors',
        highlighted ? 'border-amber-400 bg-amber-50/60 dark:border-amber-600 dark:bg-amber-950/30' : 'border-slate-200 dark:border-slate-800',
      )}
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">{t('followUp.session', { number: index })}</h3>
        <span className="text-xs text-slate-500">
          {formatDate(record.date, i18n.language)} · {findName(doctors, record.doctorId)}
          {record.status === 'signed' ? ` · ${t('followUp.signed')}` : ''}
        </span>
      </div>
      {editable ? (
        <>
          <textarea
            aria-label={t('followUp.notes')}
            dir="auto"
            rows={3}
            className={cn(controlClass, 'min-h-20 resize-y')}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <Link to={`/app/records/${record.id}`} className="text-xs font-medium text-teal-700">{t('followUp.openFull')}</Link>
            {notes !== record.notes ? (
              <Button
                size="sm"
                disabled={update.isPending}
                onClick={() =>
                  update.mutate(
                    { id: record.id, notes },
                    {
                      onSuccess: () => toast.success(t('followUp.saved')),
                      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
                    },
                  )
                }
              >
                {t('common.save')}
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <p dir="auto" className="min-h-12 text-sm whitespace-pre-line text-slate-700 dark:text-slate-200">{record.notes || '—'}</p>
          <Link to={`/app/records/${record.id}`} className="mt-2 inline-block text-xs font-medium text-teal-700">{t('followUp.openFull')}</Link>
        </>
      )}
      <SessionPrescriptions prescriptions={prescriptions} />
      {canPrescribe ? (
        <Button size="sm" variant="secondary" className="mt-2" onClick={() => setPrescribing(true)}>
          <FilePlus2 className="h-4 w-4" />
          {t('followUp.addPrescription')}
        </Button>
      ) : null}
      <Modal wide open={prescribing} title={t('prescriptions.add')} onClose={() => setPrescribing(false)}>
        {prescribing ? <PrescriptionForm patientId={record.patientId} recordId={record.id} diagnosis={contentText(t, record.diagnosisKey, record.diagnosis)} onDone={() => setPrescribing(false)} /> : null}
      </Modal>
    </article>
  )
}

function NewSessionForm({
  patientId,
  type,
  date,
  appointments,
  onDone,
}: {
  patientId: string
  type: FollowUpType
  date: string
  appointments: Appointment[]
  onDone: (date?: string) => void
}) {
  const { t, i18n } = useTranslation()
  const save = useQuickRecord()
  const canPrescribe = useCanPrescribe() && type === 'psychiatric-follow-up'
  const [prescribing, setPrescribing] = useState(false)
  const [day, setDay] = useState(date)
  const sameDay = appointments.filter((item) => item.date === day)
  const [appointmentId, setAppointmentId] = useState(sameDay[0]?.id ?? '')
  const [notes, setNotes] = useState('')

  return (
    <form
      className="rounded-xl border border-teal-300 bg-teal-50/40 p-3 dark:border-teal-800 dark:bg-teal-950/30"
      onSubmit={(event) => {
        event.preventDefault()
        // The prescription popup is a form of its own; its submit must not save the session here too.
        if (event.target !== event.currentTarget) return
        if (!notes.trim()) return
        save.mutate(
          { patientId, type, date: day, notes: notes.trim(), ...(appointmentId ? { appointmentId } : {}) },
          {
            onSuccess: () => {
              toast.success(t('followUp.saved'))
              onDone(day)
            },
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          },
        )
      }}
    >
      <h3 className="mb-2 font-semibold">{t('followUp.newSession')}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label={t('common.date')}
          type="date"
          value={day}
          onChange={(event) => {
            setDay(event.target.value)
            setAppointmentId(appointments.find((item) => item.date === event.target.value)?.id ?? '')
          }}
        />
        <Select
          label={t('followUp.appointment')}
          value={appointmentId}
          onChange={(event) => setAppointmentId(event.target.value)}
          options={[
            { value: '', label: t('followUp.noAppointment') },
            ...sameDay.map((item) => ({ value: item.id, label: `${formatDate(item.date, i18n.language)} · ${formatTime(item.time, i18n.language)}` })),
          ]}
        />
        <div className="sm:col-span-2">
          <Textarea label={t('followUp.notes')} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} autoFocus />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {canPrescribe ? (
          <Button variant="secondary" className="me-auto" onClick={() => setPrescribing(true)}>
            <FilePlus2 className="h-4 w-4" />
            {t('followUp.addPrescription')}
          </Button>
        ) : null}
        <Button variant="secondary" onClick={() => onDone()}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={!notes.trim() || save.isPending}>{t('common.save')}</Button>
      </div>
      <Modal wide open={prescribing} title={t('prescriptions.add')} onClose={() => setPrescribing(false)}>
        {prescribing ? (
          <PrescriptionForm
            patientId={patientId}
            // The session is saved first with what is written so far, and the prescription goes in it.
            beforeSave={async () => {
              const record = await save.mutateAsync({ patientId, type, date: day, notes: notes.trim(), ...(appointmentId ? { appointmentId } : {}) })
              return record.id
            }}
            onDone={(issued) => {
              setPrescribing(false)
              if (issued) {
                toast.success(t('followUp.saved'))
                onDone(day)
              }
            }}
          />
        ) : null}
      </Modal>
    </form>
  )
}

/** Follow-up visits and therapy sessions as numbered notes, with a calendar to jump between them. */
export function PatientFollowUpCard({ patientId, records, appointments, doctors }: Props) {
  const { t } = useTranslation()
  const me = useMyClinicianProfile()
  const canPrescribe = useCanPrescribe()
  const prescriptions = usePrescriptions(patientId)
  const mine = records.filter((item) => item.patientId === patientId)
  // Show a track when it has notes, or when the signed-in clinician writes that kind of note.
  const tracks = TRACKS.filter((track) => mine.some((item) => item.type === track.type) || me.data?.department === track.department)
  const [type, setType] = useState<FollowUpType | null>(null)
  const active = tracks.find((track) => track.type === type) ?? tracks[0]
  const [selected, setSelected] = useState('')
  const [adding, setAdding] = useState<string | null>(null)

  if (!active) return null

  const canAdd = me.data?.department === active.department
  const sessions = mine.filter((item) => item.type === active.type).sort((a, b) => a.date.localeCompare(b.date))
  const visits = appointments.filter((item) => item.patientId === patientId && item.status !== 'cancelled')
  const sessionDays = new Set(sessions.map((item) => item.date))
  const linked = new Set(sessions.map((item) => item.appointmentId).filter(Boolean))
  const openVisits = visits.filter((item) => !linked.has(item.id))

  function pick(date: string) {
    setSelected(date)
    if (!sessionDays.has(date) && canAdd) setAdding(date)
  }

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{t('followUp.title')}</h2>
        {tracks.length > 1 ? (
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {tracks.map((track) => (
              <button
                key={track.type}
                type="button"
                onClick={() => { setType(track.type); setSelected(''); setAdding(null) }}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium',
                  active.type === track.type ? 'bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-200' : 'text-slate-600 dark:text-slate-300',
                )}
              >
                {t(`followUp.tracks.${track.type}`)}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-sm text-slate-500">{t(`followUp.tracks.${active.type}`)}</span>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <div className="space-y-2">
          <MiniCalendar
            key={active.type}
            sessions={sessionDays}
            appointments={new Set(openVisits.map((item) => item.date))}
            selected={selected}
            onSelect={pick}
          />
          {canAdd ? (
            <Button className="w-full" onClick={() => setAdding(selected && !sessionDays.has(selected) ? selected : todayIso())}>
              <Plus className="h-4 w-4" />
              {t('followUp.add')}
            </Button>
          ) : null}
        </div>
        <div className="space-y-3">
          {adding ? (
            <NewSessionForm
              key={adding}
              patientId={patientId}
              type={active.type}
              date={adding}
              appointments={openVisits}
              onDone={(day) => {
                setAdding(null)
                if (day) setSelected(day)
              }}
            />
          ) : null}
          {sessions.length === 0 && !adding ? (
            <p className="text-sm text-slate-500">{t('followUp.empty')}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {sessions.map((record, index) => (
                <SessionCard
                  key={`${record.id}-${record.notes}`}
                  record={record}
                  index={index + 1}
                  doctors={doctors}
                  highlighted={selected === record.date}
                  prescriptions={(prescriptions.data ?? []).filter((item) => item.recordId === record.id)}
                  canPrescribe={canPrescribe && active.type === 'psychiatric-follow-up'}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
