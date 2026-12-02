import { useTranslation } from 'react-i18next'
import { Badge } from '../ui/Badge.tsx'
import type { Department } from '../../types/department.types.ts'

export function DepartmentBadge({ department }: { department: Department }) {
  const { t } = useTranslation()
  return <Badge tone={department === 'psychiatry' ? 'info' : 'success'}>{t(`departments.${department}`)}</Badge>
}
