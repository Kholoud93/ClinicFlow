import { useTranslation } from 'react-i18next'

/** Marks a patient whose birth date or gender is still missing (usually imported). */
export function IncompleteBadge() {
  const { t } = useTranslation()
  return (
    <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900">
      {t('patients.incomplete')}
    </span>
  )
}
