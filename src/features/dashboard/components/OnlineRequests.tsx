import { CheckCircle2, Globe } from 'lucide-react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAppointmentStatus, useCurrentClinic, useDoctors, useMarkConfirmationSent, useOnlineRequests, useSeesOwnOnly } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { DayAppointment } from '../../../types/appointment.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatTimestamp } from '../../../utils/formatDate.ts'
import { arabicClinicName, arabicDoctorName, arabicWhen } from '../../../utils/patient-text.ts'
import { visitUrl } from '../../../utils/visit-link.ts'
import { visitHour } from '../../../utils/visit-when.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'

/** The confirmation message for a website booking, always in Arabic for the patient. */
function confirmationText(t: TFunction, item: DayAppointment, clinic: Clinic, doctors: Doctor[] | undefined) {
  const firstName = item.patientName.split(' ')[0] ?? item.patientName
  const lines = [
    t('onlineRequests.message', {
      name: firstName,
      clinic: arabicClinicName(clinic),
      when: arabicWhen(t, item),
      clinician: arabicDoctorName(doctors, item.doctorId, item.doctorName),
      phone: clinic.phone,
    }),
    ...(item.visitToken ? [t('visitPage.reminderLink', { link: visitUrl(item.visitToken) })] : []),
  ]
  return lines.join('\n')
}

/**
 * Visits booked on the clinic's website and not confirmed yet: a WhatsApp message to send
 * each patient, then "confirmed" once they answer, which takes the visit off the list.
 */
export function OnlineRequests() {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic().data
  const doctors = useDoctors()
  const ownOnly = useSeesOwnOnly()
  const requests = useOnlineRequests()
  const markSent = useMarkConfirmationSent()
  const setStatus = useAppointmentStatus()
  const items = requests.data ?? []
  const done = items.filter((item) => item.confirmationSentAt).length

  function send(item: DayAppointment) {
    if (!clinic) return
    const link = whatsappLink(item.patientPhone, confirmationText(i18n.getFixedT('ar'), item, clinic, doctors.data))
    if (!link) return
    window.open(link, '_blank', 'noopener,noreferrer')
    markSent.mutate(item.id, { onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) })
  }

  function confirm(item: DayAppointment) {
    setStatus.mutate(
      { id: item.id, status: 'confirmed' },
      {
        onSuccess: () => toast.success(t('onlineRequests.confirmed')),
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <section className={cn(cardClass, 'p-4 sm:p-5')} id="online-requests">
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
        <Globe className="h-5 w-5 text-sky-600" />
        {t('onlineRequests.title')}
        {items.length ? <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-200">{items.length}</span> : null}
      </h2>
      {items.length ? <p className="mt-2 text-sm text-slate-500">{t('onlineRequests.progress', { done, total: items.length })}</p> : null}

      {requests.isLoading ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('common.loading')}</p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('onlineRequests.empty')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((item) => {
            const hasPhone = Boolean(whatsappLink(item.patientPhone, 'x'))
            return (
              <li key={item.id} className="space-y-2 py-2.5">
                <span className="block min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">{item.patientName}</span>
                  <span className="block text-xs text-slate-500">
                    {formatDate(item.date, i18n.language)} · <span dir="ltr">{visitHour(t, item, i18n.language)}</span>{ownOnly ? null : ` · ${item.doctorName}`}
                  </span>
                  {item.confirmationSentAt ? (
                    <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t('onlineRequests.sentAt', { date: formatTimestamp(item.confirmationSentAt, i18n.language) })}
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-wrap gap-2">
                  {hasPhone ? (
                    <button
                      type="button"
                      disabled={!clinic}
                      onClick={() => send(item)}
                      className={cn(
                        'rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60',
                        item.confirmationSentAt
                          ? 'border border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700',
                      )}
                    >
                      {item.confirmationSentAt ? t('onlineRequests.again') : t('onlineRequests.send')}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">{t('onlineRequests.noPhone')}</span>
                  )}
                  <button
                    type="button"
                    disabled={setStatus.isPending}
                    onClick={() => confirm(item)}
                    className="rounded-lg border border-sky-600 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-60 dark:text-sky-300 dark:hover:bg-sky-950/40"
                  >
                    {t('onlineRequests.confirm')}
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
