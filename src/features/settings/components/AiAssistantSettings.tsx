import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAiAssistant } from '../../../hooks/use-ai-assistant.ts'
import { useSaveAiAssistant } from '../../../hooks/use-clinic.ts'
import { cn } from '../../../utils/cn.ts'

/** The owner opts in, because the doctor's dictation is sent to an AI service. */
export function AiAssistantSettings({ initial }: { initial: boolean }) {
  const { t } = useTranslation()
  const status = useAiAssistant()
  const save = useSaveAiAssistant()
  const [enabled, setEnabled] = useState(initial)

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Sparkles className="size-4 text-teal-700" aria-hidden />
        {t('ai.settings.title')}
      </h2>
      <p className="mt-1 text-sm text-slate-500">{t('ai.settings.hint')}</p>
      <ul className="mt-3 list-disc space-y-1 ps-5 text-sm text-slate-600 dark:text-slate-300">
        <li>{t('ai.settings.privacy')}</li>
        <li>{t('ai.settings.review')}</li>
        {status.data ? <li>{t('ai.settings.usage', { used: status.data.used, limit: status.data.limit })}</li> : null}
      </ul>
      {status.data && !status.data.available ? (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">{t('ai.settings.notSetUp')}</p>
      ) : null}
      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(enabled, {
            onSuccess: () => toast.success(t('ai.settings.saved')),
            onError: () => toast.error(t('common.errorMessage')),
          })
        }}
      >
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-teal-700" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
          {t('ai.settings.enable')}
        </label>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </form>
    </section>
  )
}
