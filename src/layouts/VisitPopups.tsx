import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { NoticeToast } from '../components/shared/NoticeToast.tsx'
import type { AppNotification } from '../types/common.types.ts'
import { noticeLink } from '../utils/notice-link.ts'
import { PackageHint } from './PackageHint.tsx'

const finished = (item: AppNotification) => item.type === 'session-finished' && Boolean(item.patientId)

type VisitPopupsProps = {
  items: AppNotification[]
  onDismiss: (id: string) => void
}

/** New visit notices (a patient arrived, a session started or ended), gliding in from the right side of the screen. */
export function VisitPopups({ items, onDismiss }: VisitPopupsProps) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  if (!items.length) return null

  // Rendered on the page body: the header's blur would otherwise pin these to the header instead of the screen.
  return createPortal(
    <div className="pointer-events-none fixed right-4 top-24 z-[60] flex w-[min(26rem,calc(100%-2rem))] flex-col gap-2" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className="slide-in-right pointer-events-auto">
          <NoticeToast
            item={item}
            onView={item.appointmentId || item.patientId ? () => { onDismiss(item.id); navigate(noticeLink(item)) } : undefined}
            viewLabel={finished(item) || item.type === 'patient-assigned' ? t('notifications.openFile') : undefined}
            extra={finished(item) && item.patientId ? <PackageHint patientId={item.patientId} /> : undefined}
            onClose={() => onDismiss(item.id)}
          />
        </div>
      ))}
    </div>,
    document.body,
  )
}
