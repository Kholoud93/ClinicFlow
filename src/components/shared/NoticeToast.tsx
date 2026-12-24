import type { ReactNode } from 'react'
import { CalendarCheck, CalendarX, CheckCircle2, ClipboardCheck, Globe, UserPlus, LogIn, UserCheck, X, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AppNotification } from '../../types/common.types.ts'
import { cn } from '../../utils/cn.ts'
import { noticeText } from '../../utils/notice-text.ts'

const tones: Record<AppNotification['type'], { icon: LucideIcon; tile: string }> = {
  'patient-arrived': {
    icon: UserCheck,
    tile: 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-200',
  },
  'session-started': {
    icon: LogIn,
    tile: 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-200',
  },
  'session-finished': {
    icon: CheckCircle2,
    tile: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
  },
  'patient-confirmed': {
    icon: CalendarCheck,
    tile: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200',
  },
  'patient-cancelled': {
    icon: CalendarX,
    tile: 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200',
  },
  'doctor-absent': {
    icon: CalendarX,
    tile: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-200',
  },
  'doctor-back': {
    icon: CalendarCheck,
    tile: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
  },
  'test-booked': {
    icon: ClipboardCheck,
    tile: 'bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-200',
  },
  'online-booked': {
    icon: Globe,
    tile: 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-200',
  },
  'patient-assigned': {
    icon: UserPlus,
    tile: 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-200',
  },
}

function named(message: string, name: string) {
  const at = name ? message.indexOf(name) : -1
  if (at < 0) return message
  return (
    <>
      {message.slice(0, at)}
      <span className="font-semibold text-slate-900 dark:text-white">{name}</span>
      {message.slice(at + name.length)}
    </>
  )
}

type NoticeToastProps = {
  item: AppNotification
  onView?: () => void
  /** The view button's text; "View" when not given. */
  viewLabel?: string
  /** A line under the message, e.g. the patient's package balance. */
  extra?: ReactNode
  onClose: () => void
}

export function NoticeToast({ item, onView, viewLabel, extra, onClose }: NoticeToastProps) {
  const { t, i18n } = useTranslation()
  const tone = tones[item.type] ?? tones['patient-arrived']
  const Icon = tone.icon
  const message = noticeText(t, item, i18n.language)

  return (
    <div className="pointer-events-auto flex w-full items-center gap-3 rounded-2xl border border-slate-200/80 bg-white py-3 pe-2 ps-3 shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40">
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tone.tile)}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{named(message, item.patientName)}</p>
        {extra}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {onView ? (
          <button
            type="button"
            onClick={onView}
            className="rounded-full bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 ring-1 ring-teal-200 transition hover:bg-teal-100 dark:bg-teal-950 dark:text-teal-100 dark:ring-teal-800 dark:hover:bg-teal-900"
          >
            {viewLabel ?? t('common.view')}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
