import { CheckCircle2 } from 'lucide-react'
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
