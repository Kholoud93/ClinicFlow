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
  patientName: string
  phone: string
  reference: string
  onRestart: () => void
  onBackToClinic: () => void
}

export function BookingConfirmation({
  clinicName,
  specialtyName,
  doctorName,
  date,
  time,
  patientName,
  phone,
  reference,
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
      </section>
      <BookingSummary
        clinicName={clinicName}
        specialtyName={specialtyName}
        doctorName={doctorName}
        date={date}
        time={time}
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
