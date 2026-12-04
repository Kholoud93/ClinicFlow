import { useTranslation } from 'react-i18next'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCurrentClinic } from '../../../hooks/use-clinic.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDateTime } from '../../../utils/formatDate.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'

/** For a cancelled visit: whether the patient was emailed, with a WhatsApp shortcut to tell them. */
export function AppointmentCancellationCard({ appointment, patient }: { appointment: Appointment; patient?: Patient }) {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic().data
  const message = patient && clinic
    ? t('appointments.cancellation.whatsappMessage', {
        name: patient.firstName,
        clinic: clinic.name,
        when: formatDateTime(appointment.date, appointment.time, i18n.language),
        phone: clinic.phone,
      })
    : ''
  const whatsapp = patient?.phone ? whatsappLink(patient.phone, message) : null

  let status = t('appointments.cancellation.emailOff')
  if (clinic?.reminders.cancellationEmail) {
    status = patient?.email ? t('appointments.cancellation.emailed') : t('appointments.cancellation.noEmail')
  }

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('appointments.cancellation.title')}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{status}</p>
      {whatsapp ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            className="inline-flex items-center rounded-lg border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
          >
            {t('appointments.cancellation.whatsapp')}
          </a>
        </div>
      ) : null}
    </section>
  )
}
