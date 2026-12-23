import { addDays, format } from 'date-fns'
import { CheckCircle2, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCurrentClinic, useDayAppointments, useDoctors, useMarkWhatsappReminded, useSeesOwnOnly } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { DayAppointment } from '../../../types/appointment.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import { cn } from '../../../utils/cn.ts'
import { clinicTodayIso, formatTimestamp, parseDateOnly } from '../../../utils/formatDate.ts'
import { visitUrl } from '../../../utils/visit-link.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'
import { visitHour } from '../../../utils/visit-when.ts'
import { arabicClinicName, arabicDoctorName, arabicWhen } from '../../../utils/patient-text.ts'
import type { Doctor } from '../../../types/doctor.types.ts'

type Day = 'today' | 'tomorrow' | 'afterTomorrow'

const DAY_OFFSET: Record<Day, number> = { today: 0, tomorrow: 1, afterTomorrow: 2 }

/** The same reminder text as the one on the appointment page, ready to send on WhatsApp. */
function reminderText(t: TFunction, item: DayAppointment, clinic: Clinic, doctors: Doctor[] | undefined) {
  // Patients always get it in Arabic, whatever language the desk uses.
  const firstName = item.patientName.split(' ')[0] ?? item.patientName
  const lines = [
    t('appointments.reminder.whatsappMessage', {
      name: firstName,
      clinic: arabicClinicName(clinic),
      when: arabicWhen(t, item),
      clinician: arabicDoctorName(doctors, item.doctorId, item.doctorName),
    }),
    item.mode === 'online'
      ? item.meetingUrl
        ? t('appointments.reminder.whatsappOnline', { link: item.meetingUrl })
        : t('appointments.reminder.whatsappOnlineNoLink')
      : '',
    t('whatsappReminders.changeLine', { phone: clinic.phone }),
    ...(item.visitToken ? [t('visitPage.reminderLink', { link: visitUrl(item.visitToken) })] : []),
  ]
  return lines.filter(Boolean).join('\n')
}

/**
 * Free reminders by hand: the next day's visits, each with a button that opens
 * WhatsApp on the patient's number with the message written. The clinic keeps
 * a note of who was sent one, so the desk can see what is left.
 */
export function WhatsappReminders() {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic().data
  const doctors = useDoctors()
  const ownOnly = useSeesOwnOnly()
  const [day, setDay] = useState<Day>('tomorrow')
  // Counted from the clinic's day, wherever the browser is.
  const date = format(addDays(parseDateOnly(clinicTodayIso(clinic?.timezone)), DAY_OFFSET[day]), 'yyyy-MM-dd')
  const appointments = useDayAppointments(date)
  const mark = useMarkWhatsappReminded()

  const open = (appointments.data ?? []).filter((item) => item.status === 'pending' || item.status === 'confirmed')
  const done = open.filter((item) => item.whatsappRemindedAt).length

  function send(item: DayAppointment) {
    if (!clinic) return
    const link = whatsappLink(item.patientPhone, reminderText(i18n.getFixedT('ar'), item, clinic, doctors.data))
    if (!link) return
    window.open(link, '_blank', 'noopener,noreferrer')
    mark.mutate(item.id, { onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) })
  }

  return (
    <section className={cn(cardClass, 'p-4 sm:p-5')}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
          <MessageCircle className="h-5 w-5 text-emerald-600" />
          {t('whatsappReminders.title')}
        </h2>
        <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium dark:bg-slate-800" role="group" aria-label={t('whatsappReminders.title')}>
          {(['today', 'tomorrow', 'afterTomorrow'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={day === value}
              onClick={() => setDay(value)}
              className={cn('rounded-md px-2.5 py-1', day === value ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50' : 'text-slate-500')}
            >
              {t(`whatsappReminders.${value}`)}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-500">
        {open.length ? t('whatsappReminders.progress', { done, total: open.length }) : null}
      </p>

      {appointments.isLoading ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('common.loading')}</p>
      ) : open.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('whatsappReminders.empty')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {open.map((item) => {
            const hasPhone = Boolean(whatsappLink(item.patientPhone, 'x'))
            return (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">{item.patientName}</span>
                  <span className="block text-xs text-slate-500">
                    <span dir="ltr">{visitHour(t, item, i18n.language)}</span>{ownOnly ? null : ` · ${item.doctorName}`}
                  </span>
                  {item.whatsappRemindedAt ? (
                    <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t('whatsappReminders.sentAt', { date: formatTimestamp(item.whatsappRemindedAt, i18n.language) })}
                    </span>
                  ) : null}
                </span>
                {hasPhone ? (
                  <button
                    type="button"
                    disabled={!clinic}
                    onClick={() => send(item)}
                    className={cn(
                      'shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60',
                      item.whatsappRemindedAt
                        ? 'border border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700',
                    )}
                  >
                    {item.whatsappRemindedAt ? t('whatsappReminders.again') : t('whatsappReminders.send')}
                  </button>
                ) : (
                  <span className="shrink-0 text-xs text-slate-400">{t('whatsappReminders.noPhone')}</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
