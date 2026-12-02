import type { ReactNode } from 'react'
import { cardClass } from '../ui/styles.ts'
import { cn } from '../../utils/cn.ts'

type StatCardProps = {
  label: string
  value: string | number
  hint?: string
  icon?: ReactNode
}

export function StatCard({ label, value, hint, icon }: StatCardProps) {
  return (
    <article className={cn(cardClass, 'p-4')}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
        {icon ? <span className="text-teal-700 dark:text-teal-300">{icon}</span> : null}
      </div>
      <p className="mt-3 text-2xl font-semibold text-slate-900 dark:text-slate-50">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </article>
  )
}
