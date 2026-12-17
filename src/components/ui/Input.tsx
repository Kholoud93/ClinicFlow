import { useState, type InputHTMLAttributes, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '../../utils/cn.ts'
import { DateField } from './DateField.tsx'
import { controlClass } from './styles.ts'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hint?: string
  hideLabel?: boolean
  /** Date fields only: pick a day, then press Confirm. */
  confirmDate?: boolean
  ref?: Ref<HTMLInputElement>
}

export function Input({ label, error, hint, id, hideLabel = false, confirmDate = false, className, type, ref, ...props }: InputProps) {
  const { t } = useTranslation()
  const [revealed, setRevealed] = useState(false)
  const inputId = id ?? props.name
  const isPassword = type === 'password'

  if (type === 'date') {
    return (
      <label className="flex flex-col gap-1.5 text-sm" htmlFor={inputId}>
        <span className={cn('font-medium text-slate-700 dark:text-slate-200', hideLabel && 'sr-only')}>{label}{props.required ? <span className="ms-0.5 text-rose-600" aria-hidden>*</span> : null}</span>
        <DateField
          id={inputId}
          name={typeof props.name === 'string' ? props.name : undefined}
          ref={ref}
          value={typeof props.value === 'string' ? props.value : undefined}
          defaultValue={typeof props.defaultValue === 'string' ? props.defaultValue : undefined}
          min={typeof props.min === 'string' ? props.min : undefined}
          max={typeof props.max === 'string' ? props.max : undefined}
          disabled={props.disabled}
          required={props.required}
          placeholder={props.placeholder}
          onChange={props.onChange}
          onBlur={props.onBlur}
          error={Boolean(error)}
          confirm={confirmDate}
          className={className}
        />
        {error ? <span className="text-xs text-rose-600">{error}</span> : hint ? <span className="text-xs text-slate-500">{hint}</span> : null}
      </label>
    )
  }

  const input = (
    <input
      ref={ref}
      id={inputId}
      type={isPassword && revealed ? 'text' : type}
      className={cn(
        controlClass,
        isPassword && 'pe-10',
        error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-100',
        className,
      )}
      {...props}
    />
  )

  return (
    <label className="flex flex-col gap-1.5 text-sm" htmlFor={inputId}>
      <span className={cn('font-medium text-slate-700 dark:text-slate-200', hideLabel && 'sr-only')}>
        {label}{props.required ? <span className="ms-0.5 text-rose-600" aria-hidden>*</span> : null}
      </span>
      {isPassword ? (
        <span className="relative">
          {input}
          <button
            type="button"
            className="absolute inset-y-0 end-0 flex w-10 items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
            aria-label={revealed ? t('common.hidePassword') : t('common.showPassword')}
            aria-pressed={revealed}
            onClick={() => setRevealed((value) => !value)}
          >
            {revealed ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          </button>
        </span>
      ) : (
        input
      )}
      {error ? <span className="text-xs text-rose-600">{error}</span> : hint ? <span className="text-xs text-slate-500">{hint}</span> : null}
    </label>
  )
}
