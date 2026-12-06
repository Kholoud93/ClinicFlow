import { Monitor } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCreateQueueScreen, useRemoveQueueScreen } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { cn } from '../../../utils/cn.ts'

/** The waiting-room screen: a secret link to open on a TV at reception. */
export function QueueScreenSettings({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation()
  const create = useCreateQueueScreen()
  const remove = useRemoveQueueScreen()
  const [link, setLink] = useState('')
  const fail = (error: unknown) => toast.error(getApiErrorMessage(error, t('common.errorMessage')))

  function makeLink() {
    create.mutate(undefined, {
      onSuccess: ({ token }) => setLink(`${window.location.origin}/queue/${token}`),
      onError: fail,
    })
  }

  return (
    <section className={cn(cardClass, 'space-y-3 p-5')}>
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Monitor className="h-5 w-5 text-teal-600" />
        {t('queue.screen.title')}
      </h2>
      <p className="text-sm text-slate-500">{t('queue.screen.hint')}</p>
      {link ? (
        <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <p className="text-xs text-slate-500">{t('queue.screen.linkHint')}</p>
          <p className="break-all font-mono text-sm" dir="ltr">{link}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void navigator.clipboard?.writeText(link).then(() => toast.success(t('queue.screen.copied')))}>{t('queue.screen.copy')}</Button>
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium dark:border-slate-700">
              {t('queue.screen.open')}
            </a>
          </div>
        </div>
      ) : (
        <p className="text-sm">{enabled ? t('queue.screen.on') : t('queue.screen.off')}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant={enabled ? 'secondary' : 'primary'} disabled={create.isPending} onClick={makeLink}>
          {enabled ? t('queue.screen.newLink') : t('queue.screen.turnOn')}
        </Button>
        {enabled ? (
          <Button variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: () => setLink(''), onError: fail })}>
            {t('queue.screen.turnOff')}
          </Button>
        ) : null}
      </div>
    </section>
  )
}
