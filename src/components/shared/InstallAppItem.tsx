import { Download, Share, SquarePlus, X } from 'lucide-react'
import { useState } from 'react'
import { BrandMark } from '../brand/BrandMark.tsx'
import { Button } from '../ui/Button.tsx'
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
    <Modal open={open} onClose={onClose} title={t(document.documentElement.dataset.brand === 'gold' ? 'install.appleTitleClinic' : 'install.appleTitle')}>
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

const DISMISS_KEY = 'eyadix-install-dismissed'
const QUIET_DAYS = 14

function dismissedRecently() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY))
    return Boolean(at) && Date.now() - at < QUIET_DAYS * 86_400_000
  } catch {
    return false
  }
}

/** A strip under the header offering to install the app; closed, it stays away for two weeks. */
export function InstallAppBanner({ onAppleSteps }: { onAppleSteps: () => void }) {
  const { t } = useTranslation()
  const { mode, install } = useInstallApp()
  const [hidden, setHidden] = useState(dismissedRecently)
  if (!mode || hidden) return null
  // Dr Hamza's clinic installs as its own app, with its own logo and no Eyadix name.
  const ownBrand = document.documentElement.dataset.brand === 'gold'

  const close = () => {
    setHidden(true)
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      // The strip comes back next time; nothing else depends on it.
    }
  }

  return (
    <div role="region" aria-label={t('install.action')} className="flex items-center gap-3 border-t border-teal-100 bg-teal-50 px-4 py-2.5 sm:px-6 dark:border-teal-900 dark:bg-teal-950/60">
      {ownBrand
        ? <img src="/brand/hamza-icon-192-v2.png" alt="" className="h-9 w-9 shrink-0 rounded-lg object-contain" />
        : <BrandMark className="h-9 w-9" />}
      <p className="min-w-0 flex-1 text-sm text-teal-950 dark:text-teal-50">
        <span className="block font-semibold">{t(ownBrand ? 'install.bannerTitleClinic' : 'install.bannerTitle')}</span>
        <span className="hidden text-xs text-teal-800 sm:block dark:text-teal-200">{t('install.bannerText')}</span>
      </p>
      <Button type="button" size="sm" onClick={() => (mode === 'prompt' ? void install() : onAppleSteps())}>
        <Download className="h-4 w-4" aria-hidden />
        {t('install.short')}
      </Button>
      <button type="button" onClick={close} aria-label={t('install.dismiss')} className="rounded-lg p-1.5 text-teal-800 hover:bg-teal-100 dark:text-teal-200 dark:hover:bg-teal-900">
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  )
}
