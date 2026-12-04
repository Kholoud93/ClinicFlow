import { cardClass } from '../../../components/ui/styles.ts'
import type { ClinicService, Specialty } from '../../../types/catalog.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { useTilt } from '../../../components/ui/use-tilt.ts'
import { formatMoney } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'
import { useBookingCopy } from '../hooks/use-booking-copy.ts'

type DoctorCardProps = {
  doctor: Doctor
  specialty?: Specialty
  fee?: ClinicService
  selected?: boolean
  onSelect: () => void
}

export function DoctorCard({ doctor, specialty, fee, selected, onSelect }: DoctorCardProps) {
  const { t, bt, i18n, isMentalHealth } = useBookingCopy()
  const feeLabel = isMentalHealth && doctor.department === 'therapy' ? bt('sessionFee') : bt('consultationFee')
  const tilt = useTilt<HTMLButtonElement>()

  return (
    <button
      ref={tilt.ref}
      type="button"
      onClick={onSelect}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      className={cn(
        cardClass,
        'tilt-card w-full p-4 text-start hover:border-teal-500',
        selected && 'border-teal-700 ring-2 ring-teal-100 dark:ring-teal-950',
      )}
    >
      <span className="flex items-start gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-700 text-sm font-semibold text-white">
          {doctor.firstName.slice(0, 1)}
          {doctor.lastName.slice(0, 1)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-slate-900 dark:text-slate-50">{fullName(doctor)}</span>
          <span className="mt-1 block text-sm text-teal-800 dark:text-teal-200">
            {isMentalHealth && doctor.department !== 'general' ? `${t(`booking.mentalHealth.role.${doctor.department}`)} · ` : ''}
            {specialty ? contentText(t, specialty.nameKey, specialty.name) : ''}
          </span>
          <span className="mt-1 block text-sm text-slate-500">{contentText(t, doctor.bioKey, doctor.bio)}</span>
          <span className="mt-3 flex flex-wrap gap-2 text-xs font-medium">
            <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {bt('experience', { count: doctor.yearsExperience })}
            </span>
            {fee ? (
              <span className="rounded-lg bg-teal-50 px-2 py-1 text-teal-900 dark:bg-teal-950 dark:text-teal-100">
                {feeLabel}: {formatMoney(fee.price, i18n.language)}
              </span>
            ) : null}
            <span className="rounded-lg bg-emerald-50 px-2 py-1 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">
              {bt('availableSoon')}
            </span>
          </span>
        </span>
      </span>
    </button>
  )
}
