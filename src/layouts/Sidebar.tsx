import { BrandMark } from '../components/brand/BrandMark.tsx'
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
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition duration-200 hover:translate-x-0.5 rtl:hover:-translate-x-0.5 motion-reduce:transform-none',
                item.pinBottom && 'mt-4',
                tone === 'ink'
                  ? isActive
                    ? 'bg-gradient-to-r from-teal-400 to-cyan-300 text-slate-950 shadow-md shadow-teal-500/20 rtl:bg-gradient-to-l'
                    : 'text-slate-200 hover:bg-white/10'
                  : isActive
                    ? 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-md shadow-teal-800/25 rtl:bg-gradient-to-l'
                    : 'text-slate-700 hover:bg-teal-50 hover:text-teal-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-teal-100',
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
  /** The clinic's own logo; replaces the Eyadix mark when set. */
  logo?: string
}

export function Sidebar({ items = clinicNav, tone = 'light', eyebrow, title, logo }: SidebarProps) {
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-screen w-72 shrink-0 flex-col border-e lg:flex',
        tone === 'ink'
          ? 'border-slate-800 bg-slate-950 bg-[radial-gradient(circle_at_top,rgba(45,212,191,0.22),transparent_42%)] text-white'
          : 'border-slate-200 bg-gradient-to-b from-white via-white to-teal-50/80 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950',
      )}
    >
      <div className={cn('group flex items-center gap-3 px-5 py-5', tone === 'ink' ? 'border-b border-white/10' : 'border-b border-slate-200 dark:border-slate-800')}>
        {logo ? (
          <img src={logo} alt="" className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1 shadow-sm dark:border-slate-700" />
        ) : (
          <BrandMark tone={tone === 'ink' ? 'light' : 'teal'} className="logo-3d shadow-lg shadow-teal-900/20" />
        )}
        <div className="min-w-0">
          <p className={cn('font-logo text-lg font-bold leading-tight', tone === 'ink' ? 'text-teal-200' : 'text-teal-700 dark:text-teal-300')}>
            {eyebrow}
          </p>
          {title ? <p className={cn('truncate text-sm', tone === 'ink' ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400')}>{title}</p> : null}
        </div>
      </div>
      <SideNav items={items} tone={tone} />
    </aside>
  )
}
