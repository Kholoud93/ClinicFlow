import { RefreshCw, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button.tsx'
import { cardClass } from '../../components/ui/styles.ts'
import { getApiErrorMessage } from '../../lib/api.ts'
import type { DemoVisits } from '../../types/platform.types.ts'
import { cn } from '../../utils/cn.ts'
import { formatNumber, formatTimestamp } from '../../utils/formatDate.ts'
import { useDemoAccounts, useRebuildDemo, useRemoveDemo } from './demo-api.ts'

const DEMO_ROLES = ['owner', 'doctor', 'receptionist'] as const

/** How often the public demo was signed in to; counts only, nothing about who. */
function DemoVisitsPanel({ visits }: { visits: DemoVisits }) {
  const { t, i18n } = useTranslation()
  const periods = [
    ['demo.admin.visitsToday', visits.today],
    ['demo.admin.visitsWeek', visits.week],
    ['demo.admin.visitsMonth', visits.month],
  ] as const

  return (
    <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
      <h3 className="text-sm font-semibold">{t('demo.admin.visitsTitle')}</h3>
      <dl className="mt-2 grid grid-cols-3 gap-2">
        {periods.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800">
            <dt className="text-xs text-slate-500">{t(label)}</dt>
            <dd className="font-num text-xl font-semibold">{formatNumber(value, i18n.language)}</dd>
          </div>
        ))}
      </dl>
      {visits.month > 0 ? (
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
          {DEMO_ROLES.map((role) => `${t(`demo.roles.${role}`)}: ${formatNumber(visits.roles[role] ?? 0, i18n.language)}`).join(' · ')}
        </p>
      ) : (
        <p className="mt-2 text-xs text-slate-500">{t('demo.admin.visitsNone')}</p>
      )}
      {visits.lastAt ? (
        <p className="mt-1 text-xs text-slate-500">{t('demo.admin.visitsLast', { when: formatTimestamp(visits.lastAt, i18n.language) })}</p>
      ) : null}
      <p className="mt-1 text-xs text-slate-500">{t('demo.admin.visitsHint')}</p>
    </div>
  )
}

/** Platform admin: the public demo clinic on the login page. */
export function DemoAdminCard({ visits }: { visits?: DemoVisits | null }) {
  const { t } = useTranslation()
  const demo = useDemoAccounts()
  const rebuild = useRebuildDemo()
  const remove = useRemoveDemo()
  const live = Boolean(demo.data?.accounts.length)
  const busy = rebuild.isPending || remove.isPending

  const run = (action: typeof rebuild | typeof remove, done: string) =>
    action.mutate(undefined, {
      onSuccess: () => toast.success(t(done)),
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    })

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('demo.admin.title')}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t(live ? 'demo.admin.live' : 'demo.admin.off')}</p>
      {live ? <p className="mt-1 text-xs text-slate-500">{t('demo.admin.resetHint')}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => run(rebuild, 'demo.admin.built')}>
          <RefreshCw className={cn('h-4 w-4', rebuild.isPending && 'animate-spin')} aria-hidden="true" />
          {rebuild.isPending ? t('demo.admin.building') : t(live ? 'demo.admin.rebuild' : 'demo.admin.build')}
        </Button>
        {live ? (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => run(remove, 'demo.admin.removed')}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t('demo.admin.remove')}
          </Button>
        ) : null}
      </div>
      {visits ? <DemoVisitsPanel visits={visits} /> : null}
    </section>
  )
}
