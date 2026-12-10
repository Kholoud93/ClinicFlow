import { Download, Share, SquarePlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Modal } from '../ui/Modal.tsx'
import { MenuItem } from '../ui/Menu.tsx'
import { useInstallApp } from '../../lib/pwa.ts'

/** "Install the app" in the profile menu, when this device can install it. */
export function InstallAppItem({ onAppleSteps }: { onAppleSteps: () => void }) {
  const { t } = useTranslation()
  const { mode, install } = useInstallApp()
  if (!mode) return null

  return (
    <MenuItem onSelect={() => (mode === 'prompt' ? void install() : onAppleSteps())}>
      <span className="inline-flex items-center gap-2">
        <Download className="h-4 w-4" aria-hidden />
        {t('install.action')}
      </span>
    </MenuItem>
  )
}

/** iPhone and iPad have no install button: the app is added from Safari's Share menu. */
export function AppleInstallSteps({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Modal open={open} onClose={onClose} title={t('install.appleTitle')}>
      <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
        <li className="flex items-center gap-2">
          <Share className="h-5 w-5 shrink-0 text-teal-700 dark:text-teal-300" aria-hidden />
          {t('install.appleShare')}
        </li>
        <li className="flex items-center gap-2">
          <SquarePlus className="h-5 w-5 shrink-0 text-teal-700 dark:text-teal-300" aria-hidden />
          {t('install.appleAdd')}
        </li>
      </ol>
      <p className="mt-4 text-xs text-slate-500">{t('install.appleSafari')}</p>
    </Modal>
  )
}
