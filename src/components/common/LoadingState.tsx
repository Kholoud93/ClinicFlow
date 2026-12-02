import { useTranslation } from 'react-i18next'
import { Spinner } from '../ui/Spinner.tsx'

type LoadingStateProps = {
  label?: string
}

export function LoadingState({ label }: LoadingStateProps) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16">
      <Spinner />
      <p className="text-sm text-slate-600 dark:text-slate-300">{label ?? t('common.loading')}</p>
    </div>
  )
}
