import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useOnline } from '../../lib/pwa.ts'

/** Shown across the top while the device is offline: nothing can load or save until it is back. */
export function OfflineBanner() {
  const { t } = useTranslation()
  const online = useOnline()
  if (online) return null
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-900 dark:bg-amber-900/60 dark:text-amber-100">
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
      {t('common.offline')}
    </div>
  )
}
