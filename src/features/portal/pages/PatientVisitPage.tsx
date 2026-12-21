import { CalendarCheck, Clock, MapPin, Phone, Receipt, UserRound, Video } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { LanguageSwitcher } from '../../../components/shared/LanguageSwitcher.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { useClinicBrand } from '../../../hooks/use-clinic-brand.ts'
import { usePatientVisit, usePatientVisitAction } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { PatientVisit, VisitDetails } from '../../../types/front-desk.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney, formatTime } from '../../../utils/formatDate.ts'
import { turnIsSoon } from '../../../utils/queue-soon.ts'

const card = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900'

function Shell({ clinic, children }: { clinic?: PatientVisit['clinic']; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {clinic?.logo ? <img src={clinic.logo} alt="" className="h-9 w-9 rounded-xl object-contain" /> : null}
            <p className="truncate font-semibold text-slate-900 dark:text-slate-50">{clinic?.name}</p>
          </div>
          <LanguageSwitcher />
        </div>
      </header>
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">{children}</main>
    </div>
  )
}

function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
      <span className="mt-0.5 shrink-0 text-teal-700 dark:text-teal-300">{icon}</span>
      <span className="min-w-0">{children}</span>
    </p>
  )
}

/**
 * Counts down to the patient's estimated turn. The estimate comes from the
 * clinic every refresh, so the clock re-aims itself as visits run short or long.
 */
function TurnCountdown({ minutes, updatedAt }: { minutes: number; updatedAt: number }) {
  const { t } = useTranslation()
  const target = useMemo(() => updatedAt + minutes * 60_000, [minutes, updatedAt])
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const left = Math.max(0, Math.round((target - now) / 1000))
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return (
    <div className="mt-3">
      <p className="text-xs text-teal-800 dark:text-teal-200">{t('visitPage.countdown')}</p>
      {left > 0 ? (
        <p dir="ltr" className="mt-1 font-mono text-5xl font-bold tabular-nums text-teal-900 dark:text-teal-100" role="timer" aria-live="off">{mm}:{ss}</p>
      ) : (
        <p className="mt-1 text-lg font-semibold text-teal-900 dark:text-teal-100">{t('visitPage.anyMinute')}</p>
      )}
      <p className="mt-1 text-[11px] text-teal-700/80 dark:text-teal-300/80">{t('visitPage.countdownNote')}</p>
    </div>
  )
}

/** The patient's contact details, filled in or corrected before they come in. */
function DetailsForm({ initial, onSave, saving }: { initial: VisitDetails; onSave: (details: VisitDetails) => void; saving: boolean }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(initial)
  const contact = (key: keyof VisitDetails['emergencyContact'], next: string) => setValue({ ...value, emergencyContact: { ...value.emergencyContact, [key]: next } })
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        onSave(value)
      }}
    >
      <Input label={t('visitPage.email')} type="email" dir="ltr" value={value.email} onChange={(event) => setValue({ ...value, email: event.target.value })} />
      <Input label={t('visitPage.dateOfBirth')} type="date" confirmDate value={value.dateOfBirth} onChange={(event) => setValue({ ...value, dateOfBirth: event.target.value })} />
      <Input label={t('visitPage.address')} value={value.address} onChange={(event) => setValue({ ...value, address: event.target.value })} />
      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <legend className="px-1 text-sm font-medium">{t('visitPage.emergencyContact')}</legend>
        <Input label={t('visitPage.contactName')} value={value.emergencyContact.name} onChange={(event) => contact('name', event.target.value)} />
        <Input label={t('visitPage.contactRelationship')} value={value.emergencyContact.relationship} onChange={(event) => contact('relationship', event.target.value)} />
        <Input label={t('visitPage.contactPhone')} type="tel" dir="ltr" value={value.emergencyContact.phone} onChange={(event) => contact('phone', event.target.value)} />
      </fieldset>
      <Button type="submit" disabled={saving} className="w-full">{t('visitPage.saveDetails')}</Button>
    </form>
  )
}

/**
 * A patient's own page about one visit, opened from a WhatsApp link: when and
 * with whom, their turn on the day, confirm or cancel, the bill, and their
 * contact details. No sign-in and no medical record.
 */
export function PatientVisitPage() {
  const { t, i18n } = useTranslation()
  const { token = '' } = useParams()
  const query = usePatientVisit(token)
  const action = usePatientVisitAction(token)
  useClinicBrand(query.data?.clinic)
  const [cancelling, setCancelling] = useState(false)
  const data = query.data
  const fail = (error: unknown) => toast.error(getApiErrorMessage(error, t('common.errorMessage')))

  if (query.isLoading) return <Shell><p className="text-sm text-slate-500">{t('common.loading')}</p></Shell>
  if (!data) {
    const expired = (query.error as { response?: { status?: number } } | null)?.response?.status === 410
    return (
      <Shell>
        <section className={card}>
          <h1 className="text-lg font-semibold">{expired ? t('visitPage.expiredTitle') : t('visitPage.invalidTitle')}</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{expired ? t('visitPage.expired') : t('visitPage.invalid')}</p>
        </section>
      </Shell>
    )
  }

  const { visit, queue, clinic } = data
  const cancelled = visit.status === 'cancelled'
  const soon = Boolean(queue && !queue.inSession && turnIsSoon(queue))

  return (
    <Shell clinic={clinic}>
      <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">{t('visitPage.hello', { name: data.patient.firstName })}</h1>

      {queue ? (
        <section className={cn(card, 'border-teal-200 bg-teal-50 text-center dark:border-teal-900 dark:bg-teal-950/40')}>
          {queue.inSession ? (
            <p className="text-2xl font-bold text-teal-800 dark:text-teal-200">{t('visitPage.inSession')}</p>
          ) : queue.ahead === 0 && !queue.booked && queue.waitMinutes === 0 ? (
            <p className="text-2xl font-bold text-teal-800 dark:text-teal-200">{t('visitPage.youAreNext')}</p>
          ) : (
            <>
              {soon ? (
                <div className="mb-3 rounded-xl bg-amber-100 px-3 py-2 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
                  <p className="text-lg font-bold">{t('visitPage.soonTitle')}</p>
                  <p className="text-sm">{t(queue.booked ? 'visitPage.soonHintBooked' : 'visitPage.soonHint')}</p>
                </div>
              ) : null}
              <p className="text-sm text-teal-800 dark:text-teal-200">{t('visitPage.yourTurn')}</p>
              <p className="mt-1 text-4xl font-bold text-teal-900 dark:text-teal-100">{queue.ahead > 0 ? t('visitPage.ahead', { count: queue.ahead }) : t('visitPage.noneAhead')}</p>
              {queue.waitMinutes > 0 ? <TurnCountdown minutes={queue.waitMinutes} updatedAt={query.dataUpdatedAt} /> : null}
            </>
          )}
          <p className="mt-2 text-xs text-teal-700/80 dark:text-teal-300/80">{t('visitPage.refreshes')}</p>
        </section>
      ) : null}

      {visit.doctorOff ? (
        <section className={cn(card, 'space-y-3 border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40')}>
          <p className="font-semibold text-rose-800 dark:text-rose-200">{t('visitPage.doctorOff', { doctor: visit.doctorName })}</p>
          {clinic.slug ? (
            <a href={`/book/${clinic.slug}`} className="inline-flex rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800">{t('visitPage.bookAgain')}</a>
          ) : null}
        </section>
      ) : null}

      {data.dayTurn && !queue?.inSession ? (
        <section className={cn(card, 'flex items-center justify-between gap-4')}>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{t(data.dayTurn.arrived ? 'visitPage.arrivalTurn' : 'visitPage.dayTurn')}</p>
          <p className="text-end">
            <span className="text-3xl font-bold text-teal-800 dark:text-teal-200">{data.dayTurn.number}</span>
            {data.dayTurn.arrived ? null : <span className="ms-1 text-sm text-slate-500">{t('visitPage.dayTurnOf', { total: data.dayTurn.total })}</span>}
          </p>
        </section>
      ) : null}

      <section className={cn(card, 'space-y-3')}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{t('visitPage.yourVisit')}</h2>
          <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', cancelled ? 'bg-rose-50 text-rose-700' : 'bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200')}>
            {t(`status.${visit.status}`)}
          </span>
        </div>
        <Row icon={<CalendarCheck className="h-4 w-4" />}>{formatDate(visit.date, i18n.language)}</Row>
        <Row icon={<Clock className="h-4 w-4" />}>{visit.byArrival ? t('appointments.byArrival') : <span dir="ltr">{formatTime(visit.startTime, i18n.language)}</span>}</Row>
        <Row icon={<UserRound className="h-4 w-4" />}>{visit.doctorName}{visit.serviceName ? ` · ${visit.serviceName}` : ''}</Row>
        {visit.mode === 'online' ? (
          <Row icon={<Video className="h-4 w-4" />}>
            {visit.meetingUrl ? <a className="font-medium text-teal-700 underline" href={visit.meetingUrl} target="_blank" rel="noopener noreferrer">{t('visitPage.joinOnline')}</a> : t('visitPage.onlineNoLink')}
          </Row>
        ) : clinic.address ? (
          <Row icon={<MapPin className="h-4 w-4" />}>
            {clinic.address}
            {clinic.mapsUrl ? <> · <a className="font-medium text-teal-700 underline" href={clinic.mapsUrl} target="_blank" rel="noopener noreferrer">{t('visitPage.directions')}</a></> : null}
          </Row>
        ) : null}
        {clinic.phone ? <Row icon={<Phone className="h-4 w-4" />}><a className="text-teal-700" href={`tel:${clinic.phone}`} dir="ltr">{clinic.phone}</a></Row> : null}

        {visit.canConfirm || visit.canCancel ? (
          <div className="flex flex-wrap gap-2 pt-2">
            {visit.canConfirm ? (
              <Button disabled={action.isPending} onClick={() => action.mutate({ kind: 'confirm' }, { onSuccess: () => toast.success(t('visitPage.confirmed')), onError: fail })}>
                {t('visitPage.confirm')}
              </Button>
            ) : null}
            {visit.canCancel ? (
              <Button variant="secondary" disabled={action.isPending} onClick={() => setCancelling(true)}>{t('visitPage.cancel')}</Button>
            ) : null}
          </div>
        ) : null}
      </section>

      {data.bills.length ? (
        <section className={cn(card, 'space-y-2')}>
          <h2 className="flex items-center gap-2 text-base font-semibold"><Receipt className="h-4 w-4 text-teal-700" />{t('visitPage.bill')}</h2>
          {data.bills.map((bill) => (
            <div key={bill.number} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-slate-500">{bill.number}</span>
              <span className="text-end">
                <span className="block font-semibold">{formatMoney(bill.total, i18n.language, bill.currency ?? 'EGP')}</span>
                <span className={cn('block text-xs', bill.remaining ? 'text-amber-700' : 'text-emerald-700')}>
                  {bill.remaining ? t('visitPage.remaining', { amount: formatMoney(bill.remaining, i18n.language, bill.currency ?? 'EGP') }) : t('visitPage.paid')}
                </span>
              </span>
            </div>
          ))}
        </section>
      ) : null}

      {!cancelled && !data.detailsLocked ? (
        <section className={cn(card, 'space-y-3')}>
          <h2 className="text-base font-semibold">{t('visitPage.detailsTitle')}</h2>
          <p className="text-sm text-slate-500">{t('visitPage.detailsHint')}</p>
          <DetailsForm
            key={JSON.stringify(data.patient)}
            initial={data.patient}
            saving={action.isPending}
            onSave={(details) => action.mutate({ kind: 'details', details }, { onSuccess: () => toast.success(t('visitPage.detailsSaved')), onError: fail })}
          />
        </section>
      ) : null}

      <ConfirmDialog
        open={cancelling}
        title={t('visitPage.cancelTitle')}
        message={t('visitPage.cancelMessage', { clinic: clinic.name })}
        confirmLabel={t('visitPage.cancel')}
        cancelLabel={t('common.back')}
        onCancel={() => setCancelling(false)}
        onConfirm={() => {
          setCancelling(false)
          action.mutate({ kind: 'cancel' }, { onSuccess: () => toast.success(t('visitPage.cancelled')), onError: fail })
        }}
      />
    </Shell>
  )
}
