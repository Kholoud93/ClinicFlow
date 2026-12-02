import { useTranslation } from 'react-i18next'
import { Button } from '../ui/Button.tsx'

type ErrorStateProps = {
  title?: string
  message?: string
  onRetry?: () => void
}

export function ErrorState({ title, message, onRetry }: ErrorStateProps) {
  const { t } = useTranslation()

  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-10 text-center dark:border-rose-900 dark:bg-rose-950/40">
      <h2 className="text-base font-semibold text-rose-800 dark:text-rose-200">{title ?? t('common.errorTitle')}</h2>
      <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">{message ?? t('common.errorMessage')}</p>
      {onRetry ? (
        <Button className="mt-4" variant="secondary" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      ) : null}
    </div>
  )
}
