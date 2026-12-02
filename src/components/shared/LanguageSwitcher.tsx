import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils/cn.ts'

export function LanguageSwitcher({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const next = i18n.resolvedLanguage === 'ar' ? 'en' : 'ar'

  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800',
        className,
      )}
      onClick={() => void i18n.changeLanguage(next)}
    >
      <Languages className="h-4 w-4" />
      <span>{t('language.switch')}</span>
    </button>
  )
}
