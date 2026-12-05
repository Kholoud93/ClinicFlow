import { Bell, LogOut, Menu as MenuIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { LanguageSwitcher } from '../components/shared/LanguageSwitcher.tsx'
import { NoticeToast } from '../components/shared/NoticeToast.tsx'
import { ThemeToggle } from '../components/shared/ThemeToggle.tsx'
import { Button } from '../components/ui/Button.tsx'
import { Menu, MenuItem } from '../components/ui/Menu.tsx'
import { useAuth } from '../features/auth/use-auth.ts'
import { useMarkNotificationsRead, useNotifications } from '../hooks/use-clinic.ts'
import type { AppNotification } from '../types/common.types.ts'
import { formatTimestamp } from '../utils/formatDate.ts'

type HeaderProps = {
  onMenu: () => void
  settingsTo: string
}

export function Header({ onMenu, settingsTo }: HeaderProps) {
  const { t, i18n } = useTranslation()
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const notifications = useNotifications(session?.role === 'clinic' && Boolean(session.clinicId))
  const markRead = useMarkNotificationsRead()
  const unread = notifications.data?.filter((item) => !item.read).length ?? 0
  const text = (item: AppNotification) => t(`notifications.${item.type}`, { patient: item.patientName, doctor: item.doctorName })

  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    const list = notifications.data
    if (!list) return
    if (seen.current === null) {
      seen.current = new Set(list.map((item) => item.id))
      return
    }
    for (const item of list) {
      if (seen.current.has(item.id)) continue
      seen.current.add(item.id)
      if (item.read) continue
      const appointmentId = item.appointmentId
      toast.custom(
        (toastId) => (
          <NoticeToast
            item={item}
            onView={
              appointmentId
                ? () => {
                    toast.dismiss(toastId)
                    navigate(`/app/appointments/${appointmentId}`)
                  }
                : undefined
            }
            onClose={() => toast.dismiss(toastId)}
          />
        ),
        { id: item.id, duration: 15_000, unstyled: true },
      )
    }
  }, [navigate, notifications.data])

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
                  <Link
                    key={item.id}
                    to={item.appointmentId ? `/app/appointments/${item.appointmentId}` : '/app'}
                    className={`block rounded-xl px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 ${item.read ? '' : 'bg-teal-50/70 dark:bg-teal-950/40'}`}
                  >
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{text(item)}</p>
                    <p className="mt-1 text-xs text-slate-400">{formatTimestamp(item.createdAt, i18n.language)}</p>
                  </Link>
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
