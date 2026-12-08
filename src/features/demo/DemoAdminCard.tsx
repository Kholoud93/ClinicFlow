import { RefreshCw, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button.tsx'
import { cardClass } from '../../components/ui/styles.ts'
import { getApiErrorMessage } from '../../lib/api.ts'
import { cn } from '../../utils/cn.ts'
import { useDemoAccounts, useRebuildDemo, useRemoveDemo } from './demo-api.ts'

/** Platform admin: the public demo clinic on the login page. */
export function DemoAdminCard() {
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
    </section>
  )
}
