import { cn } from '../../utils/cn.ts'

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'
type ButtonSize = 'sm' | 'md' | 'icon'

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-br from-teal-600 to-cyan-700 text-white shadow-md shadow-teal-800/25 hover:from-teal-500 hover:to-cyan-600',
  secondary:
    'border border-slate-300 bg-white text-slate-800 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-teal-700 dark:hover:bg-slate-800',
  danger: 'bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-md shadow-rose-900/20 hover:from-rose-400 hover:to-rose-600',
  ghost: 'bg-transparent text-slate-700 shadow-none hover:bg-teal-50 hover:text-teal-800 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-teal-200',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
  icon: 'h-10 w-10',
}

export function buttonClassName(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'font-button inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-medium shadow-sm transition duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 motion-reduce:transform-none',
    variantClasses[variant],
    sizeClasses[size],
    className,
  )
}

export const controlClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-teal-950'

export const cardClass =
  'rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm shadow-slate-200/70 transition duration-300 hover:border-teal-200 hover:shadow-lg hover:shadow-teal-900/5 dark:border-slate-800 dark:bg-slate-900/95 dark:shadow-none dark:hover:border-teal-800'
