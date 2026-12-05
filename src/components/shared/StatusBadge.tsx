import { useTranslation } from 'react-i18next'
import { Badge, type BadgeTone } from '../ui/Badge.tsx'

const tones: Record<string, BadgeTone> = {
  active: 'success',
  confirmed: 'info',
  arrived: 'warning',
  'in-session': 'info',
  completed: 'success',
  paid: 'success',
  pending: 'warning',
  partial: 'info',
  trial: 'warning',
  past_due: 'danger',
  invited: 'info',
  paused: 'warning',
  expired: 'warning',
  'on-leave': 'warning',
  unpaid: 'warning',
  inactive: 'neutral',
  cancelled: 'danger',
  'no-show': 'neutral',
  overdue: 'danger',
  suspended: 'danger',
  online: 'info',
  reception: 'neutral',
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()

  return <Badge tone={tones[status] ?? 'neutral'}>{t(`status.${status}`)}</Badge>
}
