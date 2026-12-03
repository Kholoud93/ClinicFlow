import { useTranslation } from 'react-i18next'
import { cardClass } from '../../../components/ui/styles.ts'
import type { Specialty } from '../../../types/catalog.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { useBookingCopy } from '../hooks/use-booking-copy.ts'
import { DepartmentIcon } from './DepartmentIcon.tsx'

type SpecialtyCardProps = {
  specialty: Specialty
  doctorCount: number
  selected?: boolean
  onSelect: () => void
}

export function SpecialtyCard({ specialty, doctorCount, selected, onSelect }: SpecialtyCardProps) {
  const { t } = useTranslation()
  const { bt } = useBookingCopy()

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        cardClass,
        'w-full p-4 text-start hover:-translate-y-0.5 hover:border-teal-500 motion-reduce:transform-none',
        selected && 'border-teal-700 ring-2 ring-teal-100 dark:ring-teal-950',
      )}
    >
      <span className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-100">
          <DepartmentIcon department={specialty.department} className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold text-slate-900 dark:text-slate-50">
            {contentText(t, specialty.nameKey, specialty.name)}
          </span>
          <span className="mt-1 block text-sm text-slate-500">
            {contentText(t, specialty.descriptionKey, specialty.description)}
          </span>
          <span className="mt-2 block text-xs font-medium text-teal-800 dark:text-teal-200">
            {doctorCount === 1 ? bt('doctorCountOne') : bt('doctorsCount', { count: doctorCount })}
          </span>
        </span>
      </span>
    </button>
  )
}
