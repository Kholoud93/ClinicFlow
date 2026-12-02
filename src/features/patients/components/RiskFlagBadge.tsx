import { ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { RiskFlagLevel } from '../../../types/patient.types.ts'
import { cn } from '../../../utils/cn.ts'

const tones: Record<Exclude<RiskFlagLevel, 'none'>, string> = {
  low: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  moderate: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  high: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
}

// Shown next to a patient's name wherever staff meet them. Nothing for 'none'.
export function RiskFlagBadge({ level, compact }: { level: RiskFlagLevel; compact?: boolean }) {
  const { t } = useTranslation()
  if (level === 'none') {
    return null
  }
  const label = t(`patients.risk.levels.${level}`)
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', tones[level])}
      title={t('patients.risk.badgeTitle', { level: label })}
    >
      <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
      {compact ? label : t('patients.risk.badge', { level: label })}
    </span>
  )
}
