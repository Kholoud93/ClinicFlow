import { Bell, LogOut, Menu as MenuIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../components/shared/LanguageSwitcher.tsx'
import { ThemeToggle } from '../components/shared/ThemeToggle.tsx'
import { Button } from '../components/ui/Button.tsx'
import { Menu, MenuItem } from '../components/ui/Menu.tsx'
import { useAuth } from '../features/auth/use-auth.ts'
import { useMarkNotificationsRead, useNotifications } from '../hooks/use-clinic.ts'
import { formatDateTime } from '../utils/formatDate.ts'

type HeaderProps = {
  onMenu: () => void
  settingsTo: string
}

export function Header({ onMenu, settingsTo }: HeaderProps) {
  const { t, i18n } = useTranslation()
  const { session, logout } = useAuth()
  const notifications = useNotifications()
  const markRead = useMarkNotificationsRead()
  const unread = notifications.data?.filter((item) => !item.read).length ?? 0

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
          <Menu
            label={t('common.notifications')}
            trigger={
              <Button variant="ghost" size="icon" aria-label={t('common.notifications')} className="relative">
                <Bell className="h-5 w-5" />
                {unread > 0 ? <span className="pulse-dot absolute end-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-950" /> : null}
              </Button>
            }
          >
            <div className="flex items-center justify-between gap-3 px-2 py-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{t('common.notifications')}</p>
              <button type="button" className="text-xs font-medium text-teal-700" onClick={() => markRead.mutate()}>
                {t('common.markRead')}
              </button>
            </div>
            <div className="mt-1 max-h-80 space-y-1 overflow-y-auto">
              {notifications.data?.length ? (
                notifications.data.map((item) => (
                  <div key={item.id} className="rounded-xl px-3 py-2">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{t(item.titleKey)}</p>
                    <p className="text-sm text-slate-500">{t(item.bodyKey, { name: item.name })}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {formatDateTime(item.createdAt.slice(0, 10), item.createdAt.slice(11, 16), i18n.language)}
                    </p>
                  </div>
                ))
              ) : (
                <p className="px-3 py-4 text-sm text-slate-500">{t('notifications.empty')}</p>
              )}
            </div>
          </Menu>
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
