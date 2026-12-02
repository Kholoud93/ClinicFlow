import { HeartPulse } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { cn } from '../utils/cn.ts'
import { clinicNav, type NavItem } from './navigation.tsx'

type SideNavProps = {
  items: NavItem[]
  tone: 'light' | 'ink'
  onNavigate?: () => void
}

export function SideNav({ items, tone, onNavigate }: SideNavProps) {
  const { t } = useTranslation()

  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3" aria-label="Main">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                item.pinBottom && 'mt-4',
                tone === 'ink'
                  ? isActive
                    ? 'bg-white text-slate-900'
                    : 'text-slate-200 hover:bg-white/10'
                  : isActive
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{t(item.labelKey)}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}

type SidebarProps = {
  items?: NavItem[]
  tone?: 'light' | 'ink'
  eyebrow: string
  title: string
}

export function Sidebar({ items = clinicNav, tone = 'light', eyebrow, title }: SidebarProps) {
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-screen w-72 shrink-0 flex-col border-e lg:flex',
        tone === 'ink'
          ? 'border-slate-800 bg-slate-950 text-white'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900',
      )}
    >
      <div className={cn('flex items-center gap-3 px-5 py-5', tone === 'ink' ? 'border-b border-white/10' : 'border-b border-slate-200 dark:border-slate-800')}>
        <span className={cn('flex h-10 w-10 items-center justify-center rounded-2xl', tone === 'ink' ? 'bg-teal-500 text-slate-950' : 'bg-teal-700 text-white')}>
          <HeartPulse className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className={cn('text-xs font-semibold tracking-[0.16em] uppercase', tone === 'ink' ? 'text-teal-200' : 'text-teal-700 dark:text-teal-300')}>
            {eyebrow}
          </p>
          <p className={cn('truncate text-sm', tone === 'ink' ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400')}>{title}</p>
        </div>
      </div>
      <SideNav items={items} tone={tone} />
    </aside>
  )
}
