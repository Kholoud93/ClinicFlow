import { useTranslation } from 'react-i18next'
import { usePackages, usePatientPackages } from '../hooks/use-clinic.ts'
import { packageBalance } from '../utils/packages.ts'

/**
 * Under a finished-session notice: what is left on the patient's packages, or
 * that they have run out, so the front desk can offer a new one on the way out.
 */
export function PackageHint({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  // Always fetched afresh: the session's pulses were drawn moments ago.
  const enrollments = usePatientPackages(patientId, { refetchOnMount: 'always' })
  const packages = usePackages()
  const mine = (enrollments.data ?? []).filter((item) => item.patientId === patientId && item.status !== 'cancelled')
  if (!mine.length) return null
  const open = mine.filter((item) => item.status === 'active' && packageBalance(item).left > 0)
  const number = (value: number) => value.toLocaleString(i18n.language)

  if (!open.length) {
    return (
      <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
        {t('notifications.packageEnded')}
      </p>
    )
  }
  return (
    <ul className="mt-1 space-y-0.5">
      {open.map((item) => {
        const { pulses, left } = packageBalance(item)
        const name = packages.data?.find((pack) => pack.id === item.packageId)?.name ?? ''
        const low = pulses ? left < 500 : left <= 1
        return (
          <li key={item.id} className={low ? 'text-xs font-semibold text-amber-800 dark:text-amber-200' : 'text-xs text-slate-500 dark:text-slate-400'}>
            {t(pulses ? 'notifications.pulsesLeft' : 'notifications.sessionsLeft', { name, count: left, value: number(left) })}
          </li>
        )
      })}
    </ul>
  )
}
