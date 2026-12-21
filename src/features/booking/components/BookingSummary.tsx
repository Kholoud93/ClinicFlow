import { cardClass } from '../../../components/ui/styles.ts'
import type { ClinicService } from '../../../types/catalog.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatTime } from '../../../utils/formatDate.ts'
import { servicePriceLabel } from '../../../utils/service-price.ts'
import { useBookingCopy } from '../hooks/use-booking-copy.ts'

type BookingSummaryProps = {
  clinicName: string
  specialtyName: string
  doctorName: string
  date: string
  time: string
  /** Seen in arrival order: no hour. */
  byArrival?: boolean
  patientName?: string
  phone?: string
  /** The chosen session type; shows where it happens and its fee. */
  service?: ClinicService
  /** A test booked on its own: shown in place of the specialty and clinician. */
  testName?: string
}

export function BookingSummary({
  clinicName,
  specialtyName,
  doctorName,
  date,
  time,
  byArrival,
  patientName,
  phone,
  service,
  testName,
}: BookingSummaryProps) {
  const { t, bt, i18n } = useBookingCopy()

  const rows = [
    { label: t('booking.clinicLabel'), value: clinicName },
    ...(testName
      ? [{ label: t('booking.testLabel'), value: testName }]
      : [{ label: bt('stepSpecialty'), value: specialtyName }, { label: bt('stepDoctor'), value: doctorName }]),
    { label: t('common.date'), value: formatDate(date, i18n.language) },
    { label: t('common.time'), value: byArrival ? t('appointments.byArrival') : formatTime(time, i18n.language) },
  ]

  if (service) {
    rows.push({ label: t('appointments.mode'), value: t(`appointments.modes.${service.mode}`) })
    rows.push({ label: t('common.price'), value: servicePriceLabel(t, service, i18n.language) })
  }

  if (patientName) {
    rows.push({ label: t('booking.fullName'), value: patientName })
  }
  if (phone) {
    rows.push({ label: t('common.phone'), value: phone })
  }

  return (
    <aside className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{t('booking.summary')}</h2>
      <dl className="mt-4 space-y-3">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-3 text-sm">
            <dt className="text-slate-500">{row.label}</dt>
            <dd className="text-end font-medium text-slate-900 dark:text-slate-50">{row.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  )
}
