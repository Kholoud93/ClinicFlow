import type { ReactNode } from 'react'
import { cardClass } from '../ui/styles.ts'
import { useTilt } from '../ui/use-tilt.ts'
import { cn } from '../../utils/cn.ts'

export type StatTone = 'teal' | 'sky' | 'amber' | 'violet' | 'emerald' | 'rose'

type StatCardProps = {
  label: string
  value: string | number
  hint?: string
  icon?: ReactNode
  tone?: StatTone
}

const toneClasses: Record<StatTone, { icon: string; bar: string }> = {
  teal: {
    icon: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200',
    bar: 'bg-teal-500',
  },
  sky: {
    icon: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
    bar: 'bg-sky-500',
  },
  amber: {
    icon: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
    bar: 'bg-amber-500',
  },
  violet: {
    icon: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
    bar: 'bg-violet-500',
  },
  emerald: {
    icon: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
    bar: 'bg-emerald-500',
  },
  rose: {
    icon: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
    bar: 'bg-rose-500',
  },
}

export function StatCard({ label, value, hint, icon, tone = 'teal' }: StatCardProps) {
  const colors = toneClasses[tone]
  const tilt = useTilt<HTMLElement>()

  return (
    <article
      ref={tilt.ref}
      className={cn(cardClass, 'tilt-card group overflow-hidden p-4 ps-5')}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
    >
      <span className={cn('absolute inset-y-3 start-0 w-1 rounded-full', colors.bar)} />
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
        {icon ? (
          <span className={cn('flex h-10 w-10 items-center justify-center rounded-2xl transition duration-300 group-hover:scale-110 motion-reduce:transform-none', colors.icon)}>
            {icon}
          </span>
        ) : (
          <span className={cn('h-2.5 w-2.5 rounded-full', colors.bar)} />
        )}
      </div>
      <p className="mt-3 text-2xl font-semibold text-slate-900 dark:text-slate-50">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </article>
  )
}
