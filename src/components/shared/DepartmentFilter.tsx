import { useTranslation } from 'react-i18next'
import { useCurrentClinic } from '../../hooks/use-clinic.ts'
import { clinicTypeProfile } from '../../types/clinic-type.ts'
import type { Department } from '../../types/department.types.ts'
import { cn } from '../../utils/cn.ts'

export type DepartmentFilterValue = Department | 'all'

type DepartmentFilterProps = {
  value: DepartmentFilterValue
  onChange: (value: DepartmentFilterValue) => void
}

export function DepartmentFilter({ value, onChange }: DepartmentFilterProps) {
  const { t } = useTranslation()
  const clinic = useCurrentClinic()
  const departments = clinicTypeProfile(clinic.data?.type).departments
  if (departments.length < 2) return null
  const options: DepartmentFilterValue[] = ['all', ...departments]

  return (
    <div role="group" aria-label={t('departments.label')} className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
            value === option
              ? 'bg-teal-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
          )}
        >
          {option === 'all' ? t('departments.all') : t(`departments.${option}`)}
        </button>
      ))}
    </div>
  )
}
