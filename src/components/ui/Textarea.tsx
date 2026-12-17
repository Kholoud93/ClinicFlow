import type { TextareaHTMLAttributes } from 'react'
import { cn } from '../../utils/cn.ts'
import { controlClass } from './styles.ts'

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string
  error?: string
}

export function Textarea({ label, error, id, className, ...props }: TextareaProps) {
  const inputId = id ?? props.name

  return (
    <label className="flex flex-col gap-1.5 text-sm" htmlFor={inputId}>
      <span className="font-medium text-slate-700 dark:text-slate-200">{label}{props.required ? <span className="ms-0.5 text-rose-600" aria-hidden>*</span> : null}</span>
      <textarea
        id={inputId}
        className={cn(controlClass, 'min-h-24 resize-y', error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-100', className)}
        {...props}
      />
      {error ? <span className="text-xs text-rose-600">{error}</span> : null}
    </label>
  )
}
