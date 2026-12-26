import { Bandage } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCurrentClinic, useMyClinicRole } from '../../../hooks/use-clinic.ts'
import { useSpecialtyTool, useToolsDue } from '../../../hooks/use-specialty-tools.ts'
import { useNow } from '../../../hooks/use-now.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, isoDate, formatTime } from '../../../utils/formatDate.ts'
import { daysBetween } from '../../specialty-tools/components/entries/entry-utils.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'

/**
 * Casts to take off, stitches to remove, operations coming up, and pregnancy checks,
 * due dates, IUDs to change and Pap smears to repeat this week, so the desk can call
 * the patient ahead of time.
 */
export function ToolsDue() {
  const { t, i18n } = useTranslation()
  const role = useMyClinicRole()
  const clinic = useCurrentClinic().data
  const body = useSpecialtyTool('body')
  const surgery = useSpecialtyTool('surgery')
  const pregnancy = useSpecialtyTool('pregnancy')
  const heart = useSpecialtyTool('heart')
  const shown = Boolean(role) && role !== 'accountant' && (body || surgery || pregnancy || heart)
  const query = useToolsDue(shown)
  const today = isoDate(useNow())
  if (!shown) return null
  const items = query.data ?? []
  const lang = i18n.language

  return (
    <section className={cn(cardClass, 'p-4 sm:p-5')}>
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
        <Bandage className="h-5 w-5 text-teal-600" />
        {t('tools.due.title')}
      </h2>
      <p className="mt-1 text-sm text-slate-500">{t('tools.due.hint')}</p>
      {query.isLoading ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('common.loading')}</p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('tools.due.empty')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((item) => {
            const days = daysBetween(today, item.date)
            const firstName = item.patient.name.split(' ')[0] ?? item.patient.name
            const what = item.type === 'milestone' ? t(`tools.pregnancy.milestone.${item.label}`) : item.type === 'contraception' ? t(`tools.gyn.method.${item.label}`) : item.label
            const link = whatsappLink(item.patient.phone, t(`tools.due.message.${item.type}`, {
              name: firstName, what, date: formatDate(item.date, lang), time: item.time ? formatTime(item.time, lang) : '', hospital: item.hospital, clinic: clinic?.name ?? '', phone: clinic?.phone ?? '',
            }))
            return (
              <li key={`${item.type}-${item.id}-${item.label}`} className="flex items-start justify-between gap-3 py-3">
                <span className="min-w-0">
                  <Link to={`/app/patients/${item.patient.id}`} className="block truncate text-sm font-medium text-slate-900 hover:underline dark:text-slate-50">
                    {item.patient.name}
                  </Link>
                  <span className="block text-xs text-slate-500">
                    {t(`tools.due.type.${item.type}`)}{what ? `: ${what}` : ''}
                    {item.time ? <> · <bdi dir="ltr">{formatTime(item.time, lang)}</bdi></> : null}
                    {item.hospital ? ` · ${item.hospital}` : ''}
                  </span>
                  {link ? (
                    <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">
                      {t('tools.due.remind')}
                    </a>
                  ) : null}
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-xs font-medium',
                    days < 0 ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' : days === 0 ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                  )}
                >
                  {days < 0 ? t('tools.due.late', { count: -days }) : days === 0 ? t('tools.due.today') : t('tools.due.inDays', { count: days })}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
