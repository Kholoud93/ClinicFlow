import { Lightbulb } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatDate } from '../../../utils/formatDate.ts'
import type { PlanSuggestion } from './note-suggestions.ts'

/** How the doctor treated the same diagnosis before, one tap to use it. */
export function PlanSuggestions({ diagnosis, plans, onUse }: { diagnosis: string; plans: PlanSuggestion[]; onUse: (plan: string) => void }) {
  const { t, i18n } = useTranslation()
  if (!plans.length) return null
  return (
    <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3 sm:col-span-2 dark:border-teal-900 dark:bg-teal-950/30">
      <p className="flex items-center gap-2 text-sm font-medium text-teal-900 dark:text-teal-100">
        <Lightbulb className="size-4" aria-hidden />
        {t('assistant.previousPlans', { diagnosis })}
      </p>
      <ul className="mt-2 space-y-2">
        {plans.map((item) => (
          <li key={item.plan} className="flex items-start justify-between gap-3 rounded-lg bg-white p-2 text-sm dark:bg-slate-900">
            <span className="min-w-0">
              <span className="line-clamp-3 whitespace-pre-line">{item.plan}</span>
              <span className="mt-1 block text-xs text-slate-500">
                {t('assistant.usedTimes', { count: item.count })} · {t('assistant.lastOn', { date: formatDate(item.lastDate, i18n.language) })}
              </span>
            </span>
            <button type="button" className="shrink-0 rounded-md border border-teal-600 px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:text-teal-300" onClick={() => onUse(item.plan)}>
              {t('assistant.use')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
