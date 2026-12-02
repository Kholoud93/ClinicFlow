import type { SelectHTMLAttributes } from 'react'
import type { SelectOption } from '../../types/common.types.ts'
import { cn } from '../../utils/cn.ts'
import { controlClass } from './styles.ts'

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string
  options: SelectOption[]
  error?: string
  hideLabel?: boolean
}

export function Select({ label, options, error, id, hideLabel = false, className, ...props }: SelectProps) {
  const selectId = id ?? props.name

  return (
    <label className="flex flex-col gap-1.5 text-sm" htmlFor={selectId}>
      <span className={cn('font-medium text-slate-700 dark:text-slate-200', hideLabel && 'sr-only')}>
        {label}
      </span>
      <select
        id={selectId}
        className={cn(controlClass, error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-100', className)}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? <span className="text-xs text-rose-600">{error}</span> : null}
    </label>
  )
}
