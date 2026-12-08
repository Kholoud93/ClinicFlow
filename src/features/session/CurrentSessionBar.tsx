import { differenceInMinutes } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { useCurrentClinic, useDayAppointments, useMyClinicianProfile } from '../../hooks/use-clinic.ts'
import { clinicTodayIso } from '../../utils/formatDate.ts'

/**
 * A strip under the header, on every page, while one of the clinician's
 * patients is in session: one tap opens that patient's file.
 */
export function CurrentSessionBar() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const me = useMyClinicianProfile()
  const clinic = useCurrentClinic().data
  const doctorId = me.data?.id ?? ''
  const day = useDayAppointments(clinicTodayIso(clinic?.timezone), doctorId || undefined)
  if (!doctorId) return null
  const inside = (day.data ?? []).filter((item) => item.status === 'in-session' && item.doctorId === doctorId)
  if (!inside.length) return null
  const Arrow = i18n.dir() === 'rtl' ? ChevronLeft : ChevronRight

  return (
    <div className="border-b border-violet-200 bg-violet-700 text-white dark:border-violet-900">
      <div className="mx-auto flex max-w-7xl flex-col gap-1.5 px-4 py-2 sm:px-6 lg:px-8">
        {inside.map((item) => {
          const to = `/app/patients/${item.patientId}`
          const here = location.pathname === to
          const minutes = item.startedAt ? Math.max(differenceInMinutes(new Date(), new Date(item.startedAt)), 0) : null
          return (
            <Link
              key={item.id}
              to={to}
              aria-current={here ? 'page' : undefined}
              className="flex items-center gap-3 rounded-lg px-1 py-0.5 hover:bg-white/10"
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-60 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">
                <span className="opacity-80">{t('session.barLabel')} </span>
                <span className="font-semibold">{item.patientName}</span>
                {item.serviceName ? <span className="opacity-80"> · {item.serviceName}</span> : null}
                {minutes != null ? <span className="opacity-80"> · {t('session.since', { count: minutes })}</span> : null}
              </span>
              {here ? null : (
                <span className="flex shrink-0 items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-violet-800">
                  {t('session.openFile')}
                  <Arrow className="h-3.5 w-3.5" />
                </span>
              )}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
