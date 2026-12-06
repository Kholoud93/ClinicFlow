import { Mic, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../../utils/cn.ts'
import { useDictation } from './use-dictation.ts'

/**
 * Speak into a field instead of typing. Uses the browser's own speech
 * recognition (Chrome, Edge, Safari), so it costs nothing; hidden where it isn't available.
 */
export function VoiceButton({ field, onText }: { field: string; onText: (text: string) => void }) {
  const { t } = useTranslation()
  const dictation = useDictation(onText)
  if (!dictation.supported) return null
  const label = dictation.listening ? t('assistant.stopFor', { field }) : t('assistant.speakFor', { field })

  return (
    <span className="inline-flex items-center gap-2">
      {dictation.listening && dictation.interim ? (
        <span className="max-w-48 truncate text-xs text-slate-500" aria-live="polite">{dictation.interim}…</span>
      ) : null}
      {dictation.error ? <span className="text-xs text-red-600">{t(dictation.error === 'not-allowed' ? 'assistant.micBlocked' : 'assistant.micError')}</span> : null}
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-pressed={dictation.listening}
        onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
        className={cn(
          'inline-flex size-7 items-center justify-center rounded-full border transition',
          dictation.listening
            ? 'animate-pulse border-red-500 bg-red-500 text-white'
            : 'border-slate-300 text-slate-600 hover:border-teal-600 hover:text-teal-700 dark:border-slate-600 dark:text-slate-300',
        )}
      >
        {dictation.listening ? <Square className="size-3" aria-hidden /> : <Mic className="size-3.5" aria-hidden />}
      </button>
    </span>
  )
}
