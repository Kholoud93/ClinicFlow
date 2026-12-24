import { CheckCircle2, PhoneCall } from 'lucide-react'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'
import { useBookingCopy } from '../hooks/use-booking-copy.ts'
import { BookingSummary } from './BookingSummary.tsx'

type BookingConfirmationProps = {
  clinicName: string
  specialtyName: string
  doctorName: string
  date: string
  time: string
  byArrival?: boolean
  testName?: string
  patientName: string
  phone: string
  reference: string
  /** The follow-up page link, when this booking opened a new patient file. */
  visitToken?: string | null
  onRestart: () => void
  onBackToClinic: () => void
}

export function BookingConfirmation({
  clinicName,
  specialtyName,
  doctorName,
  date,
  time,
  byArrival,
  testName,
  patientName,
  phone,
  reference,
  visitToken,
  onRestart,
  onBackToClinic,
}: BookingConfirmationProps) {
  const { t, bt } = useBookingCopy()

  return (
    <div className="space-y-6">
      <section className={cn(cardClass, 'depth-panel p-6 text-center')}>
        <CheckCircle2 className="pulse-dot mx-auto h-12 w-12 text-teal-600" />
        <h2 className="mt-4 text-2xl font-semibold text-slate-900 dark:text-slate-50">{t('booking.successTitle')}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-300">
          {bt('successDescription')}
        </p>
        {/* The request is not a confirmed time until the clinic has reached the patient. */}
        <p className="mx-auto mt-4 flex max-w-xl items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-start text-sm font-medium text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-100 dark:ring-amber-900">
          <PhoneCall className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{t('booking.confirmCallNote', { phone })}</span>
        </p>
        <p className="mt-4 text-sm">
          <span className="text-slate-500">{t('booking.reference')}: </span>
          <span className="font-semibold text-slate-900 dark:text-slate-50">{reference}</span>
        </p>
        {visitToken ? (
          <a href={`/v/${visitToken}`} target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800">
            {t('booking.followPage')}
          </a>
        ) : null}
      </section>
      <BookingSummary
        clinicName={clinicName}
        specialtyName={specialtyName}
        doctorName={doctorName}
        date={date}
        time={time}
        byArrival={byArrival}
        testName={testName}
        patientName={patientName}
        phone={phone}
      />
      <div className="flex flex-wrap gap-3">
        <Button onClick={onRestart}>{t('booking.bookAnother')}</Button>
        <Button variant="secondary" onClick={onBackToClinic}>{t('booking.backToClinic')}</Button>
      </div>
    </div>
  )
}
