import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../../../components/shared/LanguageSwitcher.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'
import { useTheme } from '../use-theme.ts'

export function ThemeSettings() {
  const { t } = useTranslation()
  const { theme, setTheme } = useTheme()

  return (
    <section className={cn(cardClass, 'space-y-4 p-5')}>
      <div>
        <h2 className="text-base font-semibold">{t('common.theme')}</h2>
      </div>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">{t('common.theme')}</legend>
        <label className="flex items-center gap-3 text-sm">
          <input type="radio" name="theme" checked={theme === 'light'} onChange={() => setTheme('light')} />
          {t('common.light')}
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input type="radio" name="theme" checked={theme === 'dark'} onChange={() => setTheme('dark')} />
          {t('common.dark')}
        </label>
      </fieldset>
      <LanguageSwitcher />
    </section>
  )
}
