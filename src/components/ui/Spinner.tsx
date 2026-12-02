import { useTranslation } from 'react-i18next'

export function Spinner() {
  const { t } = useTranslation()

  return (
    <div
      role="status"
      aria-label={t('common.loading')}
      className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-teal-700"
    />
  )
}
