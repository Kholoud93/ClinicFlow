import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCurrentClinic, useMarkWhatsappReminded, useRemindAppointment } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatTimestamp } from '../../../utils/formatDate.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'
import { visitUrl } from '../../../utils/visit-link.ts'
import { arabicClinicName, arabicWhen } from '../../../utils/patient-text.ts'

/** Reminder status for an upcoming visit, with email and WhatsApp shortcuts. */
export function AppointmentReminderCard({ appointment, patient, clinician }: { appointment: Appointment; patient?: Patient; clinician: string }) {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic().data
  const remind = useRemindAppointment()
  const markWhatsapp = useMarkWhatsappReminded()
  const online = appointment.mode === 'online'
  // Patients always get it in Arabic, whatever language the desk uses.
  const ar = i18n.getFixedT('ar')
  const message = patient && clinic
    ? [
        ar('appointments.reminder.whatsappMessage', {
          name: patient.firstName,
          clinic: arabicClinicName(clinic),
          when: arabicWhen(ar, appointment),
          clinician,
        }),
        online
          ? appointment.meetingUrl
            ? ar('appointments.reminder.whatsappOnline', { link: appointment.meetingUrl })
            : ar('appointments.reminder.whatsappOnlineNoLink')
          : '',
        ...(appointment.visitToken ? [ar('visitPage.reminderLink', { link: visitUrl(appointment.visitToken) })] : []),
      ].filter(Boolean).join('\n')
    : ''
  const whatsapp = patient?.phone ? whatsappLink(patient.phone, message) : null

  let status = t('appointments.reminder.autoOff')
  if (appointment.whatsappRemindedAt) {
    status = t('appointments.reminder.whatsappSentOn', { date: formatTimestamp(appointment.whatsappRemindedAt, i18n.language) })
  } else if (appointment.reminderSentAt) {
    status = t('appointments.reminder.sentOn', { date: formatTimestamp(appointment.reminderSentAt, i18n.language) })
  } else if (clinic?.reminders.enabled) {
    status = patient?.email
      ? t('appointments.reminder.willSend', { count: clinic.reminders.hoursBefore })
      : t('appointments.reminder.noEmail')
  }

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('appointments.reminder.title')}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{status}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {patient?.email ? (
          <Button
            variant="secondary"
            disabled={remind.isPending}
            onClick={() =>
              remind.mutate(appointment.id, {
                onSuccess: () => toast.success(t('appointments.reminder.sent')),
                onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
              })
            }
          >
            {appointment.reminderSentAt ? t('appointments.reminder.sendAgain') : t('appointments.reminder.sendEmail')}
          </Button>
        ) : null}
        {whatsapp ? (
          <a
            className="inline-flex items-center rounded-lg border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              if (appointment.status === 'pending' || appointment.status === 'confirmed') markWhatsapp.mutate(appointment.id)
            }}
          >
            {t('appointments.reminder.whatsapp')}
          </a>
        ) : null}
      </div>
    </section>
  )
}
