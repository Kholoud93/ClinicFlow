import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { buttonClassName } from '../../components/ui/styles.ts'

export function NotFoundPage() {
  const { t } = useTranslation()

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold">{t('notFound.title')}</h1>
        <p className="mt-2 text-sm text-slate-500">{t('notFound.description')}</p>
        <Link to="/login" className={buttonClassName('primary', 'md', 'mt-6')}>
          {t('notFound.home')}
        </Link>
      </div>
    </main>
  )
}
