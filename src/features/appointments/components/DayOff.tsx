import { CalendarX, Check, MessageCircle, Undo2, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { DateField } from '../../../components/ui/DateField.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCallOffDay, useCloseDayOffList, useCurrentClinic, useDayOffOpen, useDayOffVisits, useDaysOff, useMarkDayOffMessaged, useMyClinicianProfile, useSeesOwnOnly, useUndoDayOff } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { DayOffVisit } from '../../../types/front-desk.types.ts'
import { cn } from '../../../utils/cn.ts'
import { clinicTodayIso, formatTime, formatVisitDate } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'

/** Calls off a clinician's day: a clinician only their own, the desk anyone's. */
export function DayOffDialog({ open, onClose, doctors }: { open: boolean; onClose: () => void; doctors: Doctor[] }) {
  const { t, i18n } = useTranslation()
  const ownOnly = useSeesOwnOnly()
  const me = useMyClinicianProfile().data
  const clinic = useCurrentClinic().data
  const [doctorId, setDoctorId] = useState('')
  const [date, setDate] = useState(() => clinicTodayIso(clinic?.timezone))
  const chosen = ownOnly ? me?.id ?? '' : doctorId
  const preview = useDayOffOpen(ownOnly ? undefined : chosen || undefined, date, open && Boolean(chosen))
  const callOff = useCallOffDay()
  const openCount = preview.data?.open ?? 0
  const close = () => {
    callOff.reset()
    onClose()
  }

  return (
    <Modal open={open} title={t(ownOnly ? 'appointments.dayOff.ownTitle' : 'appointments.dayOff.title')} onClose={close}>
      {callOff.data ? (
        <div className="space-y-3">
          <p className="font-medium">{t('appointments.dayOff.done', { count: callOff.data.cancelled })}</p>
          {callOff.data.items.length ? <DayOffList items={callOff.data.items} /> : null}
          <div className="flex justify-end"><Button onClick={close}>{t('common.close')}</Button></div>
        </div>
      ) : (
        <div className="space-y-4">
          {ownOnly ? null : (
            <Select
              label={t('appointments.dayOff.doctor')}
              value={doctorId}
              searchable
              options={[{ value: '', label: t('appointments.dayOff.chooseDoctor') }, ...doctors.filter((doctor) => !doctor.deleted).map((doctor) => ({ value: doctor.id, label: fullName(doctor) }))]}
              onChange={(event) => setDoctorId(event.target.value)}
            />
          )}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{t('appointments.dayOff.date')}</span>
            <DateField value={date} min={clinicTodayIso(clinic?.timezone)} onChange={(event) => setDate(event.target.value)} />
          </label>
          {chosen && date && preview.data ? (
            <p className={cn('rounded-xl px-3 py-2 text-sm font-medium', openCount ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100' : 'bg-slate-50 text-slate-700 dark:bg-slate-800 dark:text-slate-200')}>
              {openCount ? t('appointments.dayOff.willCancel', { count: openCount, date: formatVisitDate(date, i18n.language) }) : t('appointments.dayOff.nothing')}
            </p>
          ) : null}
          <DaysOffList enabled={open} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
            <Button
              variant="danger"
              disabled={!chosen || !date || !openCount || callOff.isPending}
              onClick={() => callOff.mutate({ doctorId: chosen, date }, { onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) })}
            >
              {t('appointments.dayOff.confirm')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}

/** The days already called off; the server says who may take each one back. */
function DaysOffList({ enabled }: { enabled: boolean }) {
  const { t, i18n } = useTranslation()
  const days = useDaysOff(enabled)
  const undo = useUndoDayOff()
  const items = days.data ?? []
  if (!items.length) return null

  return (
    <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
      <p className="text-sm font-semibold">{t('appointments.dayOff.calledOff')}</p>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={`${item.doctorId}:${item.date}`} className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{item.doctorName}</p>
              <p className="text-xs text-slate-500">{formatVisitDate(item.date, i18n.language)} · {t('appointments.dayOff.cancelledCount', { count: item.count })}</p>
            </div>
            {item.canUndo ? (
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0 whitespace-nowrap"
                disabled={undo.isPending}
                onClick={() => undo.mutate(
                  { doctorId: item.doctorId, date: item.date },
                  {
                    onSuccess: (result) => {
                      toast.success(t('appointments.dayOff.undone', { count: result.restored }))
                      if (result.kept) toast.warning(t('appointments.dayOff.keptTaken', { count: result.kept }))
                      if (result.retry) toast.warning(t('appointments.dayOff.retryLater', { count: result.retry }))
                      void days.refetch()
                    },
                    onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
                  },
                )}
              >
                <Undo2 className="h-4 w-4" />
                {t('appointments.dayOff.undo')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * One WhatsApp button per patient, marked once the message was opened. "Send to
 * all" walks through the chosen patients: WhatsApp links open one chat per tap,
 * so each tap opens the next patient's chat with the message ready.
 */
function DayOffList({ items }: { items: DayOffVisit[] }) {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic().data
  const mark = useMarkDayOffMessaged()
  const [sent, setSent] = useState<Set<string>>(() => new Set())
  const bookLink = clinic?.slug ? `${window.location.origin}/book/${clinic.slug}` : ''
  const linkFor = (item: DayOffVisit) => {
    if (!item.patientPhone) return null
    return whatsappLink(item.patientPhone, t('appointments.dayOff.whatsapp', {
      name: item.patientName.split(' ')[0] ?? '',
      doctor: item.doctorName,
      clinic: clinic?.name ?? '',
      date: formatVisitDate(item.date, i18n.language),
      time: formatTime(item.startTime, i18n.language),
      link: bookLink,
      phone: clinic?.phone ?? '',
    }))
  }
  const isDone = (item: DayOffVisit) => Boolean(item.messagedAt) || sent.has(item.id)
  const reachable = items.filter((item) => linkFor(item))
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(reachable.filter((item) => !isDone(item)).map((item) => item.id)))
  const queue = reachable.filter((item) => chosen.has(item.id) && !isDone(item))
  const allChosen = reachable.length > 0 && reachable.every((item) => chosen.has(item.id))
  const total = reachable.filter((item) => chosen.has(item.id)).length

  function markSent(item: DayOffVisit) {
    setSent((current) => new Set(current).add(item.id))
    if (!item.messagedAt) mark.mutate(item.id)
  }

  function sendNext() {
    const next = queue[0]
    const link = next ? linkFor(next) : null
    if (!next || !link) return
    window.open(link, '_blank', 'noopener,noreferrer')
    markSent(next)
  }

  function toggle(id: string) {
    setChosen((current) => {
      const copy = new Set(current)
      if (copy.has(id)) copy.delete(id)
      else copy.add(id)
      return copy
    })
  }

  return (
    <div>
      {reachable.length > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-2.5 dark:border-slate-800">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="h-4 w-4 accent-emerald-600"
              checked={allChosen}
              onChange={() => setChosen(allChosen ? new Set() : new Set(reachable.map((item) => item.id)))}
            />
            {t('appointments.dayOff.selectAll')}
          </label>
          <button
            type="button"
            disabled={!queue.length}
            onClick={sendNext}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800"
          >
            <MessageCircle className="h-4 w-4" />
            {queue.length === 0
              ? t('appointments.dayOff.allSent')
              : queue.length === total
                ? t('appointments.dayOff.sendAll', { count: total })
                : t('appointments.dayOff.sendNext', { name: queue[0].patientName, done: total - queue.length, total })}
          </button>
        </div>
      ) : null}
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((item) => {
          const done = isDone(item)
          const link = linkFor(item)
          return (
            <li key={item.id} className="flex min-w-0 items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {link && reachable.length > 1 ? (
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-emerald-600"
                    checked={chosen.has(item.id)}
                    onChange={() => toggle(item.id)}
                    aria-label={item.patientName}
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.patientName}</p>
                  <p className="text-xs text-slate-500" dir="auto">
                    <span dir="ltr">{formatTime(item.startTime, i18n.language)}</span> · {formatVisitDate(item.date, i18n.language)} · {item.doctorName}
                  </p>
                </div>
              </div>
              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => markSent(item)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold',
                    done ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' : 'bg-emerald-600 text-white hover:bg-emerald-700',
                  )}
                >
                  {done ? <Check className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
                  {done ? t('appointments.dayOff.sent') : t('appointments.dayOff.send')}
                </a>
              ) : (
                <span className="shrink-0 text-xs text-slate-500">{t('appointments.dayOff.noPhone')}</span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Patients whose visits were cancelled for a clinician's day off and still need a message. */
export function DayOffPatients({ highlight = false }: { highlight?: boolean }) {
  const { t } = useTranslation()
  const visits = useDayOffVisits()
  const closeList = useCloseDayOffList()
  const items = visits.data ?? []
  const waiting = items.filter((item) => !item.messagedAt).length
  if (!waiting) return null

  return (
    <section className={cn(cardClass, 'mb-4 p-4', highlight && 'ring-2 ring-amber-300')}>
      <div className="mb-1 flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <CalendarX className="h-4 w-4 shrink-0 text-amber-600" />
          {t('appointments.dayOff.listTitle', { count: waiting })}
        </h2>
        <button
          type="button"
          disabled={closeList.isPending}
          onClick={() => closeList.mutate(items.map((item) => item.id), { onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) })}
          className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label={t('common.close')}
          title={t('common.close')}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <DayOffList items={items} />
    </section>
  )
}
