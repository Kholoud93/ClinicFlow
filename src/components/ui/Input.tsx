import type { InputHTMLAttributes } from 'react'
import { cn } from '../../utils/cn.ts'
import { controlClass } from './styles.ts'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hideLabel?: boolean
}

export function Input({ label, error, id, hideLabel = false, className, ...props }: InputProps) {
  const inputId = id ?? props.name

  return (
    <label className="flex flex-col gap-1.5 text-sm" htmlFor={inputId}>
      <span className={cn('font-medium text-slate-700 dark:text-slate-200', hideLabel && 'sr-only')}>
        {label}
      </span>
      <input
        id={inputId}
        className={cn(controlClass, error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-100', className)}
        {...props}
      />
      {error ? <span className="text-xs text-rose-600">{error}</span> : null}
    </label>
  )
}
