import { Bell, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { AppNotification } from '../types/common.types.ts'

type VisitPopupsProps = {
  items: AppNotification[]
  onDismiss: (id: string) => void
}

/** New visit notices (a patient arrived, a session started or ended), gliding in from the right side of the screen. */
export function VisitPopups({ items, onDismiss }: VisitPopupsProps) {
  const { t } = useTranslation()
  if (!items.length) return null

  // Rendered on the page body: the header's blur would otherwise pin these to the header instead of the screen.
  return createPortal(
    <div className="pointer-events-none fixed right-4 top-24 z-[60] flex w-[min(22rem,calc(100%-2rem))] flex-col gap-2" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className="slide-in-right pointer-events-auto flex items-start gap-3 rounded-2xl border border-teal-200 bg-white p-3 shadow-xl dark:border-teal-900 dark:bg-slate-900">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white">
            <Bell className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-50">
              {t(`notifications.${item.type}`, { patient: item.patientName, doctor: item.doctorName })}
            </p>
            {item.appointmentId ? (
              <Link to={`/app/appointments/${item.appointmentId}`} onClick={() => onDismiss(item.id)} className="mt-1 inline-block text-xs font-semibold text-teal-700 dark:text-teal-300">
                {t('common.view')}
              </Link>
            ) : null}
          </div>
          <button type="button" aria-label={t('common.close')} onClick={() => onDismiss(item.id)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  )
}
