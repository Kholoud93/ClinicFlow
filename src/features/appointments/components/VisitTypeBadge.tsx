import { ClipboardCheck, Layers, RotateCcw, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { VisitType } from '../../../types/appointment.types.ts'
import { cn } from '../../../utils/cn.ts'

/**
 * Light fills with dark text, so the chip stands out both on the day board's
 * solid status cards and on plain tables, in light and dark themes.
 */
const TONES: Record<VisitType, string> = {
  first: 'bg-amber-300 text-amber-950',
  'follow-up': 'bg-sky-200 text-sky-950',
  session: 'bg-fuchsia-200 text-fuchsia-950',
  test: 'bg-lime-200 text-lime-950',
}

const ICONS = { first: Sparkles, 'follow-up': RotateCcw, session: Layers, test: ClipboardCheck } as const

export function VisitTypeBadge({ type, className }: { type: VisitType | '' | undefined; className?: string }) {
  const { t } = useTranslation()
  if (!type) return null
  const Icon = ICONS[type]
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold', TONES[type], className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {t(`visitTypes.types.${type}`)}
    </span>
  )
}
