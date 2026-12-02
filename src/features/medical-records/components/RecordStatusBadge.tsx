import { useTranslation } from 'react-i18next'
import { Badge } from '../../../components/ui/Badge.tsx'
import type { RecordStatus } from '../../../types/record.types.ts'

export function RecordStatusBadge({ status }: { status: RecordStatus }) {
  const { t } = useTranslation()
  return <Badge tone={status === 'signed' ? 'success' : 'warning'}>{t(`records.status.${status}`)}</Badge>
}
