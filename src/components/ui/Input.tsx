import type { InputHTMLAttributes } from 'react'
import { cn } from '../../utils/cn.ts'
import { controlClass } from './styles.ts'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  /** Helper text shown under the field when there is no error. */
  hint?: string
  hideLabel?: boolean
}

export function Input({ label, error, hint, id, hideLabel = false, className, ...props }: InputProps) {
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
      {error ? <span className="text-xs text-rose-600">{error}</span> : hint ? <span className="text-xs text-slate-500">{hint}</span> : null}
    </label>
  )
}
