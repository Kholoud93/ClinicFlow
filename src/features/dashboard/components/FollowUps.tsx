import { CalendarPlus, CheckCircle2, Repeat, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCurrentClinic, useFollowUpsDue, useSeesOwnOnly, useSetFollowUp } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { FollowUpChange, FollowUpDue } from '../../../types/front-desk.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, parseDateOnly, todayIso } from '../../../utils/formatDate.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'

const DAY = 24 * 60 * 60 * 1000

/**
 * Patients the clinician asked to see again whose date has come (or comes this
 * week) and who have not booked. The desk messages them on WhatsApp, books
 * them, or closes the follow-up.
 */
export function FollowUps() {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic().data
  const ownOnly = useSeesOwnOnly()
  const query = useFollowUpsDue()
  const change = useSetFollowUp()
  const items = query.data ?? []
  const today = parseDateOnly(todayIso()).getTime()

  function update(item: FollowUpDue, body: FollowUpChange) {
    change.mutate({ id: item.appointmentId, change: body }, { onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) })
  }

  function message(item: FollowUpDue) {
    const firstName = item.patientName.split(' ')[0] ?? item.patientName
    return t('followUps.message', { name: firstName, clinician: item.doctorName, clinic: clinic?.name ?? '', phone: clinic?.phone ?? '' })
  }

  return (
    <section className={cn(cardClass, 'p-4 sm:p-5')}>
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
        <Repeat className="h-5 w-5 text-teal-600" />
        {t('followUps.title')}
      </h2>
      <p className="mt-1 text-sm text-slate-500">{items.length ? t('followUps.count', { count: items.length }) : t('followUps.hint')}</p>

      {query.isLoading ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('common.loading')}</p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('followUps.empty')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((item) => {
            const days = Math.round((today - parseDateOnly(item.followUpOn).getTime()) / DAY)
            const link = whatsappLink(item.patientPhone, message(item))
            return (
              <li key={item.appointmentId} className="space-y-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <Link to={`/app/patients/${item.patientId}`} className="block truncate text-sm font-medium text-slate-900 hover:underline dark:text-slate-50">
                      {item.patientName}
                    </Link>
                    <span className="block text-xs text-slate-500">
                      {ownOnly ? '' : `${item.doctorName} · `}{t('followUps.lastVisit', { date: formatDate(item.visitDate, i18n.language) })}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-xs font-medium',
                      days > 0 ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' : days === 0 ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                    )}
                  >
                    {days > 0 ? t('followUps.late', { count: days }) : days === 0 ? t('followUps.today') : t('followUps.inDays', { count: -days })}
                  </span>
                </div>
                {item.contactedAt ? (
                  <p className="flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t('followUps.contacted')}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {link ? (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => update(item, { contacted: true })}
                      className={cn(
                        'rounded-lg px-3 py-1.5 text-xs font-semibold',
                        item.contactedAt
                          ? 'border border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700',
                      )}
                    >
                      {item.contactedAt ? t('followUps.messageAgain') : t('followUps.sendMessage')}
                    </a>
                  ) : null}
                  <Link
                    to={`/app/appointments?patient=${item.patientId}&doctor=${item.doctorId}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    {t('followUps.book')}
                  </Link>
                  <button
                    type="button"
                    onClick={() => update(item, { closed: true })}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-3.5 w-3.5" />
                    {t('followUps.close')}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
