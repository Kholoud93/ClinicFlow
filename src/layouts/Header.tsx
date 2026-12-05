import { LogOut, Menu as MenuIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../components/shared/LanguageSwitcher.tsx'
import { ThemeToggle } from '../components/shared/ThemeToggle.tsx'
import { Button } from '../components/ui/Button.tsx'
import { Menu, MenuItem } from '../components/ui/Menu.tsx'
import { useAuth } from '../features/auth/use-auth.ts'
import { NotificationsPanel } from './NotificationsPanel.tsx'

type HeaderProps = {
  onMenu: () => void
  settingsTo: string
}

export function Header({ onMenu, settingsTo }: HeaderProps) {
  const { t } = useTranslation()
  const { session, logout } = useAuth()

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t('common.menu')} onClick={onMenu}>
          <MenuIcon className="h-5 w-5" />
        </Button>
        <p className="text-sm font-semibold text-teal-800 lg:hidden dark:text-teal-200">{t('appName')}</p>
        <div className="ms-auto flex items-center gap-2">
          <ThemeToggle />
          <div className="hidden sm:block">
            <LanguageSwitcher />
          </div>
          <NotificationsPanel enabled={session?.role === 'clinic' && Boolean(session.clinicId)} />
          <Menu
            label={t('common.profile')}
            trigger={
              <button type="button" className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-sky-600 text-sm font-semibold text-white shadow-md shadow-teal-700/30">
                  {session?.name.slice(0, 1)}
                </span>
                <span className="hidden sm:block">
                  <span className="block text-sm font-medium text-slate-900 dark:text-slate-50">{session?.name}</span>
                  <span className="block text-xs text-slate-500">{session?.email}</span>
                </span>
              </button>
            }
          >
            <div className="px-3 py-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{session?.name}</p>
              <p className="text-xs text-slate-500">{session?.email}</p>
            </div>
            <MenuItem>
              <Link to={settingsTo} className="block">
                {t('nav.settings')}
              </Link>
            </MenuItem>
            <MenuItem onSelect={logout}>
              <span className="inline-flex items-center gap-2">
                <LogOut className="h-4 w-4" />
                {t('common.logout')}
              </span>
            </MenuItem>
          </Menu>
        </div>
      </div>
    </header>
  )
}
