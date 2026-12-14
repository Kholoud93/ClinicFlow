import { useQuery } from '@tanstack/react-query'
import { ChevronDown, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, type BadgeTone } from '../../components/ui/Badge.tsx'
import { cardClass } from '../../components/ui/styles.ts'
import { clinicApi } from '../../services/clinic-api.ts'
import { cn } from '../../utils/cn.ts'
import { formatDate } from '../../utils/formatDate.ts'

const levelTone: BadgeTone[] = ['success', 'info', 'warning', 'danger']

/** Short tests the patient took on the clinic's site and sent with a booking. Hidden when there are none. */
export function SiteScreeningsCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState('')
  const query = useQuery({ queryKey: ['screenings', patientId], queryFn: () => clinicApi.siteScreenings(patientId) })
  const items = query.data ?? []
  if (items.length === 0) return null

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('siteScreenings.title')}</h2>
      <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((item) => (
          <li key={item.id} className="py-2">
            <button type="button" className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 py-1 text-start" aria-expanded={open === item.id} onClick={() => setOpen(open === item.id ? '' : item.id)}>
              <span className="font-medium">{item.title}</span>
              <bdi dir="ltr" className="text-xs text-slate-500">{item.instrument}</bdi>
              <span className="text-sm text-slate-500">{formatDate(item.takenOn, i18n.language)}</span>
              <span className="ms-auto flex items-center gap-2">
                {item.flagged ? (
                  <Badge tone="danger">
                    <TriangleAlert className="me-1 inline h-3.5 w-3.5" aria-hidden />
                    {t('siteScreenings.flagged')}
                  </Badge>
                ) : null}
                <Badge tone={levelTone[item.level] ?? 'neutral'}>{item.band || t('siteScreenings.score', { score: item.score, max: item.max })}</Badge>
                <ChevronDown className={cn('h-4 w-4 text-slate-400 transition', open === item.id && 'rotate-180')} aria-hidden />
              </span>
            </button>
            {open === item.id ? (
              <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900/60">
                <p className="font-medium tabular-nums">{t('siteScreenings.score', { score: item.score, max: item.max })}</p>
                <ol className="space-y-1.5">
                  {item.items.map((row, index) => (
                    <li key={index} className="grid gap-1 sm:grid-cols-[1fr_auto] sm:gap-4">
                      <span className="text-slate-600 dark:text-slate-300 [unicode-bidi:plaintext]">{index + 1}. {row.question}</span>
                      <span className="font-medium [unicode-bidi:plaintext]">{row.answer}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
