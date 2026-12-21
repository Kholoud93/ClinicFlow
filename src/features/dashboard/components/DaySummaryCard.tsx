import { addDays, format } from 'date-fns'
import { ClipboardCheck, Share2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCurrentClinic, useDaySummary } from '../../../hooks/use-clinic.ts'
import type { DaySummary } from '../../../types/front-desk.types.ts'
import { cn } from '../../../utils/cn.ts'
import { clinicTodayIso, formatDate, formatMoney, formatTime, parseDateOnly } from '../../../utils/formatDate.ts'

type Day = 'today' | 'yesterday'

/** The day as a WhatsApp message the owner can send to themselves or a partner. */
function summaryText(t: ReturnType<typeof useTranslation>['t'], language: string, clinicName: string, day: DaySummary) {
  const money = (value: number) => formatMoney(value, language)
  const methods = Object.entries(day.byMethod)
    .filter(([, value]) => value)
    .map(([method, value]) => `• ${t(`methods.${method}`)}: ${money(value)}`)
  const doctors = day.doctors.map((row) => `• ${row.name}: ${t('daySummary.visitsCount', { count: row.completed })}`)
  return [
    t('daySummary.message.title', { clinic: clinicName, date: formatDate(day.date, language) }),
    '',
    t('daySummary.message.visits', { completed: day.visits.completed, booked: day.visits.booked }),
    ...(day.visits.noShow ? [t('daySummary.message.noShow', { count: day.visits.noShow })] : []),
    ...(day.visits.cancelled ? [t('daySummary.message.cancelled', { count: day.visits.cancelled })] : []),
    ...(day.newPatients ? [t('daySummary.message.newPatients', { count: day.newPatients })] : []),
    ...(doctors.length ? ['', t('daySummary.message.byDoctor'), ...doctors] : []),
    '',
    t('daySummary.message.income', { amount: money(day.income) }),
    ...methods,
    ...(day.expenses ? [t('daySummary.message.expenses', { amount: money(day.expenses) })] : []),
    t('daySummary.message.net', { amount: money(day.net) }),
    '',
    day.tomorrow.booked
      ? t('daySummary.message.tomorrow', { count: day.tomorrow.booked, time: day.tomorrow.firstTime ? formatTime(day.tomorrow.firstTime, language) : '' })
      : t('daySummary.message.tomorrowEmpty'),
  ].join('\n')
}

function Figure({ label, value, tone }: { label: string; value: string | number; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={cn('text-lg font-semibold', tone === 'good' && 'text-emerald-700 dark:text-emerald-300', tone === 'bad' && 'text-rose-700 dark:text-rose-300')}>{value}</p>
    </div>
  )
}

/** The owner's end of day: visits, money and tomorrow, ready to send on WhatsApp. */
export function DaySummaryCard() {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic().data
  const [day, setDay] = useState<Day>('today')
  // The clinic's day, wherever the browser is.
  const today = clinicTodayIso(clinic?.timezone)
  const date = day === 'today' ? today : format(addDays(parseDateOnly(today), -1), 'yyyy-MM-dd')
  const query = useDaySummary(date)
  const data = query.data
  const money = (value: number) => formatMoney(value, i18n.language)
  const share = data ? `https://wa.me/?text=${encodeURIComponent(summaryText(t, i18n.language, clinic?.name ?? '', data))}` : null

  return (
    <section className={cn(cardClass, 'p-4 sm:p-5')}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
          <ClipboardCheck className="h-5 w-5 text-teal-600" />
          {t('daySummary.title')}
        </h2>
        <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium dark:bg-slate-800" role="group" aria-label={t('daySummary.title')}>
          {(['yesterday', 'today'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={day === value}
              onClick={() => setDay(value)}
              className={cn('rounded-md px-2.5 py-1', day === value ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50' : 'text-slate-500')}
            >
              {t(`daySummary.${value}`)}
            </button>
          ))}
        </div>
      </div>

      {!data ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('common.loading')}</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Figure label={t('daySummary.completed')} value={`${data.visits.completed} / ${data.visits.booked}`} />
            <Figure label={t('daySummary.noShow')} value={data.visits.noShow} tone={data.visits.noShow ? 'bad' : undefined} />
            <Figure label={t('daySummary.income')} value={money(data.income)} tone="good" />
            <Figure label={t('daySummary.net')} value={money(data.net)} tone={data.net < 0 ? 'bad' : undefined} />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            {data.tomorrow.booked
              ? t('daySummary.tomorrow', { count: data.tomorrow.booked, time: data.tomorrow.firstTime ? formatTime(data.tomorrow.firstTime, i18n.language) : '' })
              : t('daySummary.tomorrowEmpty')}
          </p>
          {share ? (
            <a
              href={share}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Share2 className="h-4 w-4" />
              {t('daySummary.send')}
            </a>
          ) : null}
        </>
      )}
    </section>
  )
}
