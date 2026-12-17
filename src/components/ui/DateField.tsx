import * as Popover from '@radix-ui/react-popover'
import { CalendarDays } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type FocusEvent, type Ref } from 'react'
import { DayPicker } from 'react-day-picker'
import { ar, enUS } from 'react-day-picker/locale'
import 'react-day-picker/style.css'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils/cn.ts'
import { formatDate, isoDate, parseDateOnly, todayIso } from '../../utils/formatDate.ts'
import { controlClass } from './styles.ts'

type DateFieldProps = {
  id?: string
  name?: string
  value?: string
  defaultValue?: string
  min?: string
  max?: string
  disabled?: boolean
  required?: boolean
  clearable?: boolean
  /** Picking a day only marks it; a Confirm button sets it (for birth dates, after choosing the year). */
  confirm?: boolean
  placeholder?: string
  className?: string
  error?: boolean
  'aria-label'?: string
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void
  ref?: Ref<HTMLInputElement>
}

export function DateField({
  id,
  name,
  value,
  defaultValue,
  min,
  max,
  disabled,
  required,
  clearable = true,
  confirm = false,
  placeholder,
  className,
  error,
  'aria-label': ariaLabel,
  onChange,
  onBlur,
  ref,
}: DateFieldProps) {
  const { t, i18n } = useTranslation()
  const arabic = i18n.language.startsWith('ar')
  const controlled = value !== undefined
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState('')
  const [inner, setInner] = useState(defaultValue ?? '')
  const current = controlled ? value : inner
  const shown = confirm && pending ? pending : current
  const parsed = shown ? parseDateOnly(shown) : undefined
  const selected = parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined
  const today = todayIso()
  const todayAllowed = (!min || today >= min) && (!max || today <= max)
  const locale = arabic ? ar : enUS

  useEffect(() => {
    if (controlled) return
    const next = inputRef.current?.value
    if (next) setInner(next)
  }, [controlled])

  function assignRef(node: HTMLInputElement | null) {
    inputRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }

  function emit(next: string) {
    const node = inputRef.current
    if (node) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(node, next)
    }
    if (!controlled) setInner(next)
    onChange?.({
      target: { value: next, name: name ?? '' },
      currentTarget: { value: next, name: name ?? '' },
    } as ChangeEvent<HTMLInputElement>)
  }

  function choose(next: string) {
    emit(next)
    setOpen(false)
  }

  const blocked = [
    ...(min ? [{ before: parseDateOnly(min) }] : []),
    ...(max ? [{ after: parseDateOnly(max) }] : []),
  ]

  return (
    <div className={className ? className : 'w-full'}>
      <Popover.Root modal open={open} onOpenChange={(next) => { setOpen(next); setPending('') }}>
        <input
          ref={assignRef}
          tabIndex={-1}
          aria-hidden="true"
          autoComplete="off"
          className="sr-only"
          name={name}
          required={required}
          disabled={disabled}
          {...(controlled ? { value: current } : { defaultValue })}
          onChange={(event) => {
            if (!controlled) setInner(event.target.value)
            onChange?.(event)
          }}
          onBlur={onBlur}
        />
        <Popover.Trigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-label={ariaLabel}
            aria-haspopup="dialog"
            className={cn(
              controlClass,
              'flex items-center justify-between gap-2 text-start',
              !current && 'text-slate-400 dark:text-slate-500',
              error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-100',
            )}
          >
            <span className="truncate">{current ? formatDate(current, i18n.language) : placeholder ?? t('common.pickDate')}</span>
            <CalendarDays className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300" aria-hidden />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            data-date-picker
            align="start"
            sideOffset={6}
            collisionPadding={12}
            onWheel={(event) => event.stopPropagation()}
            onTouchMove={(event) => event.stopPropagation()}
            className="pointer-events-auto z-[80] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl shadow-slate-900/10 outline-none dark:border-slate-700 dark:bg-slate-900"
          >
            <DayPicker
              mode="single"
              required
              selected={selected}
              onSelect={(day) => (confirm ? setPending(isoDate(day)) : choose(isoDate(day)))}
              locale={locale}
              dir={i18n.dir()}
              numerals="latn"
              captionLayout="dropdown"
              navLayout="around"
              showOutsideDays
              defaultMonth={selected}
              startMonth={min ? parseDateOnly(min) : new Date(1920, 0)}
              endMonth={max ? parseDateOnly(max) : new Date(new Date().getFullYear() + 6, 11)}
              disabled={blocked.length > 0 ? blocked : undefined}
              className="cf-calendar"
            />
            <div className="mt-1 flex items-center justify-between gap-2 border-t border-slate-200 pt-2 dark:border-slate-800">
              {clearable ? (
                <button
                  type="button"
                  className="rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  onClick={() => choose('')}
                >
                  {t('common.clear')}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={!todayAllowed}
                className="rounded-lg px-2 py-1 text-sm font-medium text-teal-700 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-teal-300 dark:hover:bg-slate-800"
                onClick={() => todayAllowed && choose(today)}
              >
                {t('common.today')}
              </button>
              {confirm ? (
                <button
                  type="button"
                  disabled={!pending && !current}
                  className="rounded-lg bg-teal-700 px-3 py-1 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={() => choose(pending || current)}
                >
                  {t('common.confirmDate')}
                </button>
              ) : null}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}
