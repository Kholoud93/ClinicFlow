import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCurrentClinic, useMyEarnings } from '../../../hooks/use-clinic.ts'
import type { EarningsMode } from '../../../types/billing.types.ts'
import { cn } from '../../../utils/cn.ts'
import { clinicTodayIso, formatMoney, formatNumber } from '../../../utils/formatDate.ts'

function monthRange(month: string) {
  const [year, index] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }
}

/** A clinician's own completed sessions in a month and what they earned, with an in-clinic / online filter. */
export function MyEarningsCard() {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic()
  // The clinic's month until one is picked (null), wherever the browser is.
  const [chosenMonth, setMonth] = useState<string | null>(null)
  const month = chosenMonth ?? clinicTodayIso(clinic.data?.timezone).slice(0, 7)
  const [mode, setMode] = useState<EarningsMode>('all')
  const { from, to } = monthRange(month)
  // Asked once the clinic's month is known, so the browser's month is never fetched first.
  const mine = useMyEarnings(from, to, mode, Boolean(chosenMonth || clinic.data || clinic.isError))
  // No clinician profile linked to this account: nothing to show.
  if (mine.isSuccess && !mine.data) return null
  const data = mine.data
  const money = (value: number) => formatMoney(value, i18n.language)
  const dollars = (value: number) => formatMoney(value, i18n.language, 'USD')

  return (
    <section className={cn(cardClass, 'depth-panel space-y-4 p-5')}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{t('myEarnings.title')}</h2>
          <p className="text-sm text-slate-500">{t('myEarnings.hint')}</p>
        </div>
        <Input label={t('finance.month')} type="month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('finance.modeFilter')}>
        {(['all', 'in-person', 'online'] as const).map((item) => (
          <Button key={item} variant={mode === item ? 'primary' : 'secondary'} aria-pressed={mode === item} onClick={() => setMode(item)}>
            {t(`finance.modes.${item}`)}
          </Button>
        ))}
      </div>
      {data ? (
        <dl className={cn('grid gap-4 text-sm', data.hasShare === false ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}>
          <div>
            <dt className="text-xs text-slate-500">{t('myEarnings.sessions')}</dt>
            <dd className="text-xl font-semibold">{formatNumber(data.sessions, i18n.language)}</dd>
            {data.unbilledSessions > 0 ? <dd className="text-xs text-amber-700">{t('finance.unbilled', { count: data.unbilledSessions })}</dd> : null}
            {(data.unpaidSessions ?? 0) > 0 ? <dd className="text-xs text-amber-700">{t('finance.unpaidSessions', { count: data.unpaidSessions })}</dd> : null}
          </div>
          <div>
            <dt className="text-xs text-slate-500">{data.onCollected ? t('myEarnings.revenueCollected') : t('myEarnings.revenue')}</dt>
            <dd className="text-xl font-semibold">{money(data.revenue)}</dd>
            {data.usd.revenue > 0 ? <dd className="font-semibold">{dollars(data.usd.revenue)}</dd> : null}
          </div>
          {data.hasShare === false ? null : <div>
            <dt className="text-xs text-slate-500">{data.onCollected ? t('myEarnings.earnedCollected') : t('myEarnings.earned')}</dt>
            <dd className="text-xl font-semibold text-emerald-700">{money(data.earned)}</dd>
            {data.onCollected && (data.expectedEarned ?? 0) > data.earned ? <dd className="text-xs text-amber-700">{t('finance.expectedShare', { amount: money(data.expectedEarned ?? 0) })}</dd> : null}
            {(data.dueLater ?? 0) > 0 ? <dd className="text-xs text-sky-700 dark:text-sky-300">{t('finance.dueLater', { amount: money(data.dueLater ?? 0) })}</dd> : null}
            {data.usd.earned > 0 ? <dd className="font-semibold text-emerald-700">{dollars(data.usd.earned)}</dd> : null}
          </div>}
        </dl>
      ) : null}
    </section>
  )
}
