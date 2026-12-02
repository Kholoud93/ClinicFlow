import { useTranslation } from 'react-i18next'
import { Badge, type BadgeTone } from '../../../components/ui/Badge.tsx'
import type { MeasureSeverity } from '../../../types/measure.types.ts'

const tones: Record<MeasureSeverity, BadgeTone> = {
  minimal: 'success',
  mild: 'info',
  moderate: 'warning',
  'moderately-severe': 'danger',
  severe: 'danger',
}

export function SeverityBadge({ severity }: { severity: MeasureSeverity }) {
  const { t } = useTranslation()
  return <Badge tone={tones[severity]}>{t(`measures.severity.${severity}`)}</Badge>
}
