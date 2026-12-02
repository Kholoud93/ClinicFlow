import { useTranslation } from 'react-i18next'
import { cn } from '../../../utils/cn.ts'
import type { BookingStep } from '../types/booking.types.ts'

const flowSteps = ['specialty', 'doctor', 'schedule', 'details', 'done'] as const

export function BookingProgress({ step }: { step: BookingStep }) {
  const { t } = useTranslation()
  if (step === 'landing') {
    return null
  }

  const activeIndex = flowSteps.indexOf(step)
  const labels = {
    specialty: t('booking.stepSpecialty'),
    doctor: t('booking.stepDoctor'),
    schedule: t('booking.stepSchedule'),
    details: t('booking.stepDetails'),
    done: t('booking.stepDone'),
  }

  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {flowSteps.map((item, index) => {
        const active = index === activeIndex
        const complete = index < activeIndex

        return (
          <li
            key={item}
            className={cn(
              'rounded-xl px-3 py-2 text-xs font-medium',
              active && 'bg-teal-700 text-white',
              complete && 'bg-teal-50 text-teal-900 dark:bg-teal-950 dark:text-teal-100',
              !active && !complete && 'bg-white text-slate-500 dark:bg-slate-900',
            )}
          >
            {index + 1}. {labels[item]}
          </li>
        )
      })}
    </ol>
  )
}
