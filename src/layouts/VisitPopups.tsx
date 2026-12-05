import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { NoticeToast } from '../components/shared/NoticeToast.tsx'
import type { AppNotification } from '../types/common.types.ts'

type VisitPopupsProps = {
  items: AppNotification[]
  onDismiss: (id: string) => void
}

/** New visit notices (a patient arrived, a session started or ended), gliding in from the right side of the screen. */
export function VisitPopups({ items, onDismiss }: VisitPopupsProps) {
  const navigate = useNavigate()
  if (!items.length) return null

  // Rendered on the page body: the header's blur would otherwise pin these to the header instead of the screen.
  return createPortal(
    <div className="pointer-events-none fixed right-4 top-24 z-[60] flex w-[min(26rem,calc(100%-2rem))] flex-col gap-2" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className="slide-in-right pointer-events-auto">
          <NoticeToast
            item={item}
            onView={item.appointmentId ? () => { onDismiss(item.id); navigate(`/app/appointments/${item.appointmentId}`) } : undefined}
            onClose={() => onDismiss(item.id)}
          />
        </div>
      ))}
    </div>,
    document.body,
  )
}
