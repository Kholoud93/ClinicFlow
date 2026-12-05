import type { ReactNode } from 'react'
import { cn } from '../../utils/cn.ts'
import { cardClass } from './styles.ts'

export function DataTable({ children }: { children: ReactNode }) {
  return (
    <div className={cn(cardClass, 'hidden overflow-x-auto md:block')}>
      <table className="w-full min-w-[720px] text-sm">{children}</table>
    </div>
  )
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead className="border-b border-slate-200 text-xs tracking-wide text-slate-500 uppercase dark:border-slate-800">
      {children}
    </thead>
  )
}

export function Th({ children }: { children: ReactNode }) {
  return <th className="px-4 py-3 text-start font-medium">{children}</th>
}

export function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn('px-4 py-3 text-start align-middle text-slate-700 dark:text-slate-200', className)}>{children}</td>
}

export function MobileCards({ children }: { children: ReactNode }) {
  return <div className="space-y-3 md:hidden">{children}</div>
}

export function RecordCard({
  title,
  meta,
  action,
}: {
  title: ReactNode
  meta: ReactNode
  action?: ReactNode
}) {
  return (
    <article className={cn(cardClass, 'p-4')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-900 dark:text-slate-50">{title}</h3>
          <div className="mt-2 space-y-1 text-sm text-slate-500 dark:text-slate-400">{meta}</div>
        </div>
        {action}
      </div>
    </article>
  )
}
