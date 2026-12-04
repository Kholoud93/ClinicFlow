import { cn } from '../../../utils/cn.ts'
import { useBookingCopy } from '../hooks/use-booking-copy.ts'
import type { BookingStep } from '../types/booking.types.ts'

const flowSteps = ['specialty', 'doctor', 'schedule', 'details', 'done'] as const

export function BookingProgress({ step }: { step: BookingStep }) {
  const { bt } = useBookingCopy()
  if (step === 'landing') {
    return null
  }

  const activeIndex = flowSteps.indexOf(step)
  const labels = {
    specialty: bt('stepSpecialty'),
    doctor: bt('stepDoctor'),
    schedule: bt('stepSchedule'),
    details: bt('stepDetails'),
    done: bt('stepDone'),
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
              'rounded-xl px-3 py-2 text-xs font-medium shadow-sm transition duration-300',
              active && 'scale-[1.04] bg-gradient-to-br from-teal-600 to-cyan-700 text-white shadow-md shadow-teal-800/25 motion-reduce:transform-none',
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
