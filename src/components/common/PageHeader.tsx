import type { ReactNode } from 'react'

type PageHeaderProps = {
  title: string
  description?: string
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          <span className="accent-sheen mb-2 block h-1.5 w-14 rounded-full bg-gradient-to-r from-teal-500 via-sky-500 to-amber-400 rtl:bg-gradient-to-l" />
          {title}
        </h1>
        {description ? <p className="mt-1 max-w-2xl text-sm font-light text-slate-600 dark:text-slate-300">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}
