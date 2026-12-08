import { differenceInMinutes } from 'date-fns'
import { useNow } from '../../hooks/use-now.ts'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { useCan, useCurrentClinic, useDayAppointments, useMyClinicianProfile, useMyClinicRole } from '../../hooks/use-clinic.ts'
import { cn } from '../../utils/cn.ts'
import { clinicTodayIso } from '../../utils/formatDate.ts'

const CLINICIAN_ROLES = ['doctor', 'psychiatrist', 'therapist']

/**
 * A strip under the header, on every page, while patients are in session:
 * a clinician sees their own patient, the front desk and managers see every
 * patient inside with their clinician. One tap opens the patient's file.
 */
export function CurrentSessionBar() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const now = useNow()
  const role = useMyClinicRole()
  const canView = useCan('appointments.view')
  const me = useMyClinicianProfile()
  const clinic = useCurrentClinic().data
  const clinician = Boolean(role && CLINICIAN_ROLES.includes(role))
  const doctorId = clinician ? (me.data?.id ?? '') : ''
  const day = useDayAppointments(clinicTodayIso(clinic?.timezone), doctorId || undefined)
  if (!canView || (clinician && !doctorId)) return null
  const inside = (day.data ?? []).filter((item) => item.status === 'in-session' && (!clinician || item.doctorId === doctorId))
  if (!inside.length) return null
  const Arrow = i18n.dir() === 'rtl' ? ChevronLeft : ChevronRight
  const single = inside.length === 1

  return (
    <div className="border-b border-violet-200 bg-violet-700 text-white dark:border-violet-900">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2 sm:px-6 lg:px-8">
        <span className="flex shrink-0 items-center gap-2 text-sm opacity-90">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
          </span>
          {t('session.barLabel')}
        </span>
        {inside.map((item) => {
          const to = `/app/patients/${item.patientId}`
          const here = location.pathname === to
          const minutes = item.startedAt ? Math.max(differenceInMinutes(now, new Date(item.startedAt)), 0) : null
          const details = [clinician ? item.serviceName : item.doctorName, minutes != null ? t('session.since', { count: minutes }) : ''].filter(Boolean).join(' · ')
          return (
            <Link
              key={item.id}
              to={to}
              aria-current={here ? 'page' : undefined}
              className={cn(
                'flex min-w-0 items-center gap-2 rounded-lg py-1 text-sm',
                single ? 'flex-1 px-1 hover:bg-white/10' : 'bg-white/15 px-2.5 hover:bg-white/25',
                here && !single ? 'ring-2 ring-white' : '',
              )}
            >
              <span className="min-w-0 truncate">
                <span className="font-semibold">{item.patientName}</span>
                {details ? <span className="opacity-80"> · {details}</span> : null}
              </span>
              {single && !here ? (
                <span className="ms-auto flex shrink-0 items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-violet-800">
                  {t('session.openFile')}
                  <Arrow className="h-3.5 w-3.5" />
                </span>
              ) : null}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
