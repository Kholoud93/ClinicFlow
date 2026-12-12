import * as Popover from '@radix-ui/react-popover'
import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ChangeEvent, type FocusEvent, type Ref, type SelectHTMLAttributes } from 'react'
import type { SelectOption } from '../../types/common.types.ts'
import { cn } from '../../utils/cn.ts'
import { controlClass } from './styles.ts'

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> & {
  label: string
  options: SelectOption[]
  error?: string
  hideLabel?: boolean
  /** Adds a search box at the top of the list: typing a letter or two narrows it. */
  searchable?: boolean
  searchLabel?: string
  ref?: Ref<HTMLSelectElement>
}

/** Folds the Arabic letter variants people type interchangeably, and drops diacritics. */
function fold(text: string) {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim()
}

/** An option matches when one of its words starts with the search, or it contains it. */
function matches(label: string, search: string) {
  const term = fold(search)
  if (!term) return true
  const text = fold(label)
  return text.split(/\s+/).some((word) => word.startsWith(term)) || text.includes(term)
}

export function Select({
  label,
  options,
  error,
  id,
  hideLabel = false,
  className,
  ref,
  value,
  defaultValue,
  onChange,
  onBlur,
  name,
  disabled,
  required,
  searchable = false,
  searchLabel,
}: SelectProps) {
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const reactId = useId()
  const selectId = id ?? name ?? reactId
  const listId = `${selectId}-listbox`
  const controlled = value !== undefined
  const selectRef = useRef<HTMLSelectElement>(null)
  const [open, setOpen] = useState(false)
  const [inner, setInner] = useState(String(defaultValue ?? ''))
  const current = String(controlled ? value : inner)
  const selected = options.find((option) => option.value === current)
  const display = selected?.label ?? ''

  useEffect(() => {
    if (controlled) return
    const next = selectRef.current?.value
    if (next !== undefined) setInner(next)
  }, [controlled])

  function assignRef(node: HTMLSelectElement | null) {
    selectRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }

  function emit(next: string) {
    const node = selectRef.current
    if (node) {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
      setter?.call(node, next)
    }
    if (!controlled) setInner(next)
    onChange?.({
      target: { value: next, name: name ?? '' },
      currentTarget: { value: next, name: name ?? '' },
    } as ChangeEvent<HTMLSelectElement>)
  }

  function choose(next: string) {
    emit(next)
    setOpen(false)
    setSearch('')
  }

  const shown = searchable ? options.filter((option) => matches(option.label, search)) : options

  return (
    <label className={cn('flex w-full flex-col gap-1.5 text-sm', className)} htmlFor={selectId}>
      <span className={cn('font-medium text-slate-700 dark:text-slate-200', hideLabel && 'sr-only')}>
        {label}
      </span>
      <div className="relative w-full">
        <select
          ref={assignRef}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          id={`${selectId}-native`}
          name={name}
          required={required}
          disabled={disabled}
          {...(controlled ? { value: current } : { defaultValue })}
          onChange={(event) => {
            if (!controlled) setInner(event.target.value)
            onChange?.(event)
          }}
          onBlur={onBlur as ((event: FocusEvent<HTMLSelectElement>) => void) | undefined}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Popover.Root
          modal
          open={open}
          onOpenChange={(next) => {
            if (disabled) return
            setOpen(next)
            if (!next) setSearch('')
          }}
        >
          <Popover.Trigger asChild>
            <button
              id={selectId}
              type="button"
              disabled={disabled}
              aria-haspopup="listbox"
              aria-expanded={open}
              aria-controls={listId}
              aria-label={hideLabel ? label : undefined}
              className={cn(
                controlClass,
                'flex cursor-pointer items-center justify-between gap-2 text-start',
                open && 'border-teal-700 ring-2 ring-teal-100 dark:ring-teal-950',
                !display && 'text-slate-400 dark:text-slate-500',
                error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-100',
              )}
            >
              <span className="min-w-0 flex-1 truncate">{display || '—'}</span>
              <ChevronDown
                className={cn('h-4 w-4 shrink-0 text-teal-700 transition duration-200 dark:text-teal-300', open && 'rotate-180')}
                aria-hidden
              />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              data-select-menu
              id={listId}
              role="listbox"
              aria-labelledby={selectId}
              align="start"
              sideOffset={6}
              collisionPadding={12}
              onOpenAutoFocus={(event) => {
                if (!searchable) return
                event.preventDefault()
                // After the opening frame, or a surrounding dialog keeps focus on the trigger.
                requestAnimationFrame(() => searchRef.current?.focus())
              }}
              onWheel={(event) => event.stopPropagation()}
              onTouchMove={(event) => event.stopPropagation()}
              className="pointer-events-auto z-[80] max-h-64 w-[var(--radix-popover-trigger-width)] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 outline-none dark:border-slate-700 dark:bg-slate-900"
            >
              {searchable ? (
                <div className="sticky -top-1.5 z-10 -mx-1.5 -mt-1.5 mb-1 bg-white p-1.5 dark:bg-slate-900">
                  <input
                    ref={searchRef}
                    type="search"
                    value={search}
                    aria-label={searchLabel ?? label}
                    className={cn(controlClass, 'py-2')}
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        if (shown[0]) choose(shown[0].value)
                      }
                    }}
                  />
                </div>
              ) : null}
              {searchable && shown.length === 0 ? <p className="px-3 py-2.5 text-sm text-slate-500">—</p> : null}
              {shown.map((option) => {
                const active = option.value === current
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-start text-sm transition outline-none',
                      active
                        ? 'bg-teal-600 text-white shadow-sm shadow-teal-900/20'
                        : 'text-slate-700 hover:bg-teal-50 hover:text-teal-900 dark:text-slate-200 dark:hover:bg-teal-950/50 dark:hover:text-teal-100',
                    )}
                    onClick={() => choose(option.value)}
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {active ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
                  </button>
                )
              })}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
      {error ? <span className="text-xs text-rose-600">{error}</span> : null}
    </label>
  )
}
