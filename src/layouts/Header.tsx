import { Bell, BellOff, BellRing, LogOut, Menu as MenuIcon, Volume2 } from 'lucide-react'
import { BrandMark } from '../components/brand/BrandMark.tsx'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { enablePush, disablePush, usePushNotices } from '../lib/pwa.ts'
import { AppleInstallSteps, InstallAppBanner, InstallAppItem } from '../components/shared/InstallAppItem.tsx'
import { LanguageSwitcher } from '../components/shared/LanguageSwitcher.tsx'
import { ThemeToggle } from '../components/shared/ThemeToggle.tsx'
import { Button } from '../components/ui/Button.tsx'
import { Menu, MenuItem } from '../components/ui/Menu.tsx'
import { useAuth } from '../features/auth/use-auth.ts'
import { useMarkNotificationsRead, useNotifications } from '../hooks/use-clinic.ts'
import type { AppNotification } from '../types/common.types.ts'
import { formatTimestamp } from '../utils/formatDate.ts'
import { noticeLink } from '../utils/notice-link.ts'
import { noticeText } from '../utils/notice-text.ts'
import { notificationSoundOn, playArrivalChime, setNotificationSoundOn, unlockNotificationSound } from '../utils/notification-sound.ts'
import { VisitPopups } from './VisitPopups.tsx'
import { QuickAdd } from '../features/dashboard/components/QuickAdd.tsx'

type HeaderProps = {
  onMenu: () => void
  settingsTo: string
  /** On phones, show the clinic's logo and name instead of the Eyadix mark. */
  clinicLogo?: string
  clinicName?: string
}

/** A small on/off switch drawn inside a toggle button (the button carries aria-pressed). */
function Switch({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition ${on ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'start-[1.125rem]' : 'start-0.5'}`} />
    </span>
  )
}

export function Header({ onMenu, settingsTo, clinicLogo, clinicName }: HeaderProps) {
  const { t, i18n } = useTranslation()
  const { session, logout } = useAuth()
  const notifications = useNotifications(session?.role === 'clinic' && Boolean(session.clinicId))
  const markRead = useMarkNotificationsRead()
  const unread = notifications.data?.filter((item) => !item.read).length ?? 0
  const text = (item: AppNotification) => noticeText(t, item, i18n.language)

  const [appleSteps, setAppleSteps] = useState(false)
  const push = usePushNotices()
  const [pushBusy, setPushBusy] = useState(false)
  const togglePush = async () => {
    if (push === 'install-first') {
      setAppleSteps(true)
      return
    }
    if (push === 'blocked') {
      toast.info(t('push.blockedHelp'))
      return
    }
    setPushBusy(true)
    try {
      if (push === 'on') {
        await disablePush()
        toast.success(t('push.turnedOff'))
      } else {
        const state = await enablePush(i18n.language)
        if (state === 'on') toast.success(t('push.turnedOn'))
        else if (state === 'blocked') toast.info(t('push.blockedHelp'))
      }
    } catch {
      toast.error(t('push.failed'))
    } finally {
      setPushBusy(false)
    }
  }
  const [popups, setPopups] = useState<AppNotification[]>([])
  const [soundOn, setSoundOn] = useState(notificationSoundOn)
  const soundRef = useRef(soundOn)
  useEffect(() => {
    soundRef.current = soundOn
  }, [soundOn])
  useEffect(() => {
    const unlock = unlockNotificationSound()
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])
  const dismiss = (id: string) => setPopups((current) => current.filter((item) => item.id !== id))

  // Pop up notices that arrive while the app is open. The first load only sets the baseline.
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    const list = notifications.data
    if (!list) return
    if (seen.current === null) {
      seen.current = new Set(list.map((item) => item.id))
      return
    }
    const fresh = list.filter((item) => !seen.current?.has(item.id))
    fresh.forEach((item) => seen.current?.add(item.id))
    const shown = fresh.filter((item) => !item.read)
    if (!shown.length) return
    setPopups((current) => [...shown, ...current].slice(0, 3))
    if (soundRef.current && shown.some((item) => item.type === 'patient-arrived')) playArrivalChime()
    // A finished session stays up until the front desk opens or closes it: the
    // patient is on the way out and may want to renew their package.
    shown.filter((item) => item.type !== 'session-finished').forEach((item) => setTimeout(() => dismiss(item.id), 15_000))
  }, [notifications.data])

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t('common.menu')} onClick={onMenu}>
          <MenuIcon className="h-5 w-5" />
        </Button>
        {clinicLogo ? (
          <p className="flex min-w-0 items-center gap-2 text-sm font-bold text-teal-800 lg:hidden dark:text-teal-200">
            <img src={clinicLogo} alt="" className="h-8 w-8 shrink-0 rounded-lg bg-white object-contain p-0.5" />
            <span className="truncate">{clinicName}</span>
          </p>
        ) : (
          <p className="font-logo flex items-center gap-2 text-sm font-bold text-teal-800 lg:hidden dark:text-teal-200"><BrandMark className="h-7 w-7" />{t('appName')}</p>
        )}
        <div className="ms-auto flex items-center gap-2">
          {session?.role === 'clinic' && session.clinicId ? <QuickAdd /> : null}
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
            <button
              type="button"
              aria-pressed={soundOn}
              onClick={() => {
                const next = !soundOn
                setSoundOn(next)
                setNotificationSoundOn(next)
                if (next) playArrivalChime()
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-xs text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {soundOn ? <Volume2 className="h-4 w-4 text-teal-700 dark:text-teal-300" aria-hidden /> : <BellOff className="h-4 w-4" aria-hidden />}
              <span className="min-w-0 flex-1">{soundOn ? t('notifications.soundOn') : t('notifications.soundOff')}</span>
              <Switch on={soundOn} />
            </button>
            {session?.role === 'clinic' && push !== 'unsupported' ? (
              <button
                type="button"
                aria-pressed={push === 'on'}
                disabled={pushBusy}
                onClick={() => void togglePush()}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-60 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {push === 'on' ? <BellRing className="h-4 w-4 text-teal-700 dark:text-teal-300" aria-hidden /> : <BellOff className="h-4 w-4" aria-hidden />}
                <span className="min-w-0 flex-1">{t(`push.state.${push}`)}</span>
                {push === 'on' || push === 'off' ? <Switch on={push === 'on'} /> : null}
              </button>
            ) : null}
            <div className="mt-1 max-h-80 space-y-1 overflow-y-auto">
              {notifications.data?.length ? (
                notifications.data.map((item) => (
                  <Link
                    key={item.id}
                    to={noticeLink(item)}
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
                {session?.photo ? (
                  <img src={session.photo} alt="" className="h-9 w-9 rounded-full object-cover shadow-md shadow-teal-700/30" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-sky-600 text-sm font-semibold text-white shadow-md shadow-teal-700/30">
                    {session?.name.slice(0, 1)}
                  </span>
                )}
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
            <InstallAppItem onAppleSteps={() => setAppleSteps(true)} />
            <MenuItem onSelect={logout}>
              <span className="inline-flex items-center gap-2">
                <LogOut className="h-4 w-4" />
                {t('common.logout')}
              </span>
            </MenuItem>
          </Menu>
        </div>
      </div>
      <InstallAppBanner onAppleSteps={() => setAppleSteps(true)} />
      <VisitPopups items={popups} onDismiss={dismiss} />
      <AppleInstallSteps open={appleSteps} onClose={() => setAppleSteps(false)} />
    </header>
  )
}
