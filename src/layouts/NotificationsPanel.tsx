import * as Dialog from '@radix-ui/react-dialog'
import { Bell, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button.tsx'
import { useMarkNotificationsRead, useNotifications } from '../hooks/use-clinic.ts'
import type { AppNotification } from '../types/common.types.ts'
import { formatTimestamp } from '../utils/formatDate.ts'

const POP_UP_FOR = 15_000

/**
 * The bell and everything behind it. The list opens as a panel from the side of
 * the screen, and notices that arrive while the app is open slide in from the
 * same side.
 */
export function NotificationsPanel({ enabled }: { enabled: boolean }) {
  const { t, i18n } = useTranslation()
  const notifications = useNotifications(enabled)
  const markRead = useMarkNotificationsRead()
  const [open, setOpen] = useState(false)
  const [popups, setPopups] = useState<AppNotification[]>([])
  const unread = notifications.data?.filter((item) => !item.read).length ?? 0
  const text = (item: AppNotification) => t(`notifications.${item.type}`, { patient: item.patientName, doctor: item.doctorName })
  const link = (item: AppNotification) => (item.appointmentId ? `/app/appointments/${item.appointmentId}` : '/app')
  const dismiss = (id: string) => setPopups((current) => current.filter((item) => item.id !== id))

  // The first load only sets the baseline; anything unread that turns up after it pops up.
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
    shown.forEach((item) => setTimeout(() => dismiss(item.id), POP_UP_FOR))
  }, [notifications.data])

  return (
    <>
      <Dialog.Root open={open} onOpenChange={(next) => { setOpen(next); if (next) setPopups([]) }}>
        <Dialog.Trigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('common.notifications')} className="relative">
            <Bell className="h-5 w-5" />
            {unread > 0 ? <span className="pulse-dot absolute end-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-950" /> : null}
          </Button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fade-in fixed inset-0 z-50 bg-slate-950/40" />
          <Dialog.Content className="slide-in-end fixed inset-y-0 end-0 z-50 flex w-full max-w-sm flex-col border-s border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 dark:border-slate-800">
              <Dialog.Title className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
                <Bell className="h-5 w-5 text-teal-600" />
                {t('common.notifications')}
              </Dialog.Title>
              <div className="flex items-center gap-1">
                {unread > 0 ? (
                  <button type="button" className="rounded-lg px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950" onClick={() => markRead.mutate()}>
                    {t('common.markRead')}
                  </button>
                ) : null}
                <Dialog.Close aria-label={t('common.close')} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-4 w-4" />
                </Dialog.Close>
              </div>
            </div>
            <Dialog.Description className="sr-only">{t('common.notifications')}</Dialog.Description>
            <div className="flex-1 space-y-1 overflow-y-auto p-3">
              {notifications.data?.length ? (
                notifications.data.map((item) => (
                  <Link
                    key={item.id}
                    to={link(item)}
                    onClick={() => setOpen(false)}
                    className={`block rounded-xl px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 ${item.read ? '' : 'bg-teal-50/70 dark:bg-teal-950/40'}`}
                  >
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{text(item)}</p>
                    <p className="mt-1 text-xs text-slate-400">{formatTimestamp(item.createdAt, i18n.language)}</p>
                  </Link>
                ))
              ) : (
                <p className="px-3 py-8 text-center text-sm text-slate-500">{t('notifications.empty')}</p>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {popups.length ? (
        <div className="pointer-events-none fixed end-4 top-24 z-[60] flex w-[min(22rem,calc(100%-2rem))] flex-col gap-2" aria-live="polite">
          {popups.map((item) => (
            <div key={item.id} className="slide-in-end pointer-events-auto flex items-start gap-3 rounded-2xl border border-teal-200 bg-white p-3 shadow-xl dark:border-teal-900 dark:bg-slate-900">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white">
                <Bell className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{text(item)}</p>
                <Link to={link(item)} onClick={() => dismiss(item.id)} className="mt-1 inline-block text-xs font-semibold text-teal-700 dark:text-teal-300">
                  {t('common.view')}
                </Link>
              </div>
              <button type="button" aria-label={t('common.close')} onClick={() => dismiss(item.id)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </>
  )
}
