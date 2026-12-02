import { useTranslation } from 'react-i18next'
import { Badge } from '../ui/Badge.tsx'
import type { Department } from '../../types/department.types.ts'

export function DepartmentBadge({ department }: { department: Department }) {
  const { t } = useTranslation()
  const tone = department === 'psychiatry' ? 'info' : department === 'therapy' ? 'success' : 'neutral'
  return <Badge tone={tone}>{t(`departments.${department}`)}</Badge>
}
