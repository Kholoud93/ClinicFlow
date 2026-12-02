import { useTranslation } from 'react-i18next'
import { Badge, type BadgeTone } from '../../../components/ui/Badge.tsx'
import { highestRisk, type RiskAssessment, type RiskLevel } from '../../../types/record.types.ts'

const tones: Record<RiskLevel, BadgeTone> = {
  none: 'neutral',
  low: 'info',
  moderate: 'warning',
  high: 'danger',
}

export function RiskBadge({ risk, level }: { risk?: RiskAssessment; level?: RiskLevel }) {
  const { t } = useTranslation()
  const value = level ?? (risk ? highestRisk(risk) : 'none')
  return <Badge tone={tones[value]}>{t(`records.riskLevels.${value}`)}</Badge>
}
