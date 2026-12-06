import { Mic, Sparkles, Square } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { useAiAssistant, useDraftVisitNote } from '../../../hooks/use-ai-assistant.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { cn } from '../../../utils/cn.ts'
import { draftToFields, type DraftFields } from '../draft-fields.ts'
import { useDictation } from '../use-dictation.ts'

/**
 * The doctor talks (or types) about the visit in their own words; the
 * assistant drafts the note's fields for them to review before saving.
 */
export function VisitAssistant({ patientId, hasContent, onDraft }: { patientId?: string; hasContent: () => boolean; onDraft: (fields: DraftFields) => void }) {
  const { t } = useTranslation()
  const status = useAiAssistant()
  const draft = useDraftVisitNote()
  const [text, setText] = useState('')
  const [toCheck, setToCheck] = useState<string[]>([])
  const dictation = useDictation((phrase) => setText((current) => (current ? `${current} ${phrase}` : phrase)))

  if (!status.data?.enabled || !status.data.available) return null
  const left = Math.max(status.data.limit - status.data.used, 0)

  return (
    <section className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 sm:col-span-2 dark:border-teal-900 dark:bg-teal-950/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-teal-900 dark:text-teal-100">
          <Sparkles className="size-4" aria-hidden />
          {t('ai.title')}
        </h3>
        <span className="text-xs text-slate-500">{t('ai.left', { count: left })}</span>
      </div>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{dictation.supported ? t('ai.hint') : t('ai.hintTypeOnly')}</p>
      <label className="mt-3 block">
        <span className="sr-only">{t('ai.transcript')}</span>
        <textarea
          className="min-h-28 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
          placeholder={t('ai.placeholder')}
          maxLength={12000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      {dictation.listening && dictation.interim ? <p className="mt-1 text-sm text-slate-500" aria-live="polite">{dictation.interim}…</p> : null}
      {dictation.error ? <p className="mt-1 text-sm text-red-600">{t(dictation.error === 'not-allowed' ? 'ai.micBlocked' : 'ai.micError')}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {dictation.supported ? (
          <Button
            type="button"
            variant={dictation.listening ? 'danger' : 'secondary'}
            onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
          >
            {dictation.listening ? <Square className="me-2 size-4" aria-hidden /> : <Mic className="me-2 size-4" aria-hidden />}
            {dictation.listening ? t('ai.stop') : t('ai.speak')}
          </Button>
        ) : null}
        <Button
          type="button"
          disabled={text.trim().length < 10 || draft.isPending || left === 0}
          onClick={() => {
            if (dictation.listening) dictation.stop()
            if (hasContent() && !window.confirm(t('ai.replaceConfirm'))) return
            draft.mutate(
              { transcript: text.trim(), patientId },
              {
                onSuccess: ({ draft: result }) => {
                  onDraft(draftToFields(result, {
                    history: t('ai.labels.history'),
                    exam: t('ai.labels.exam'),
                    medicines: t('ai.labels.medicines'),
                    followUp: t('ai.labels.followUp'),
                  }))
                  setToCheck(result.toCheck)
                  toast.success(t('ai.done'))
                },
                onError: (error) => toast.error(getApiErrorMessage(error, t('ai.failed'))),
              },
            )
          }}
        >
          <Sparkles className={cn('me-2 size-4', draft.isPending && 'animate-pulse')} aria-hidden />
          {draft.isPending ? t('ai.writing') : t('ai.write')}
        </Button>
      </div>
      {toCheck.length ? (
        <div role="note" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          <p className="font-medium">{t('ai.toCheck')}</p>
          <ul className="mt-1 list-disc ps-5">
            {toCheck.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      ) : null}
      <p className="mt-3 text-xs text-slate-500">{t('ai.review')}</p>
    </section>
  )
}
