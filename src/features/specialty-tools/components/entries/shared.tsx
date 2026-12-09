import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../../components/ui/Button.tsx'
import { DateField } from '../../../../components/ui/DateField.tsx'
import { Input } from '../../../../components/ui/Input.tsx'
import { cardClass } from '../../../../components/ui/styles.ts'
import { useRemoveToolEntry } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import { cn } from '../../../../utils/cn.ts'

/** The card every tool sits in on the patient file. */
export function ToolSection({ title, hint, addLabel, onAdd, children }: { title: string; hint?: string; addLabel?: string; onAdd?: () => void; children: ReactNode }) {
  return (
    <section className={cn(cardClass, 'min-w-0 p-5')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {hint ? <p className="mt-1 text-sm text-slate-500">{hint}</p> : null}
        </div>
        {onAdd && addLabel ? (
          <Button variant="secondary" onClick={onAdd}>
            <Plus className="size-4" aria-hidden />
            {addLabel}
          </Button>
        ) : null}
      </div>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  )
}

/** A number field spec: the record key, its label key, unit and limits. */
export type NumberSpec = { key: string; label: string; unit?: string; step?: string; min?: number; max?: number }


export function NumberFields({ specs, values, onChange, columns = 3 }: { specs: NumberSpec[]; values: Record<string, string>; onChange: (key: string, value: string) => void; columns?: 2 | 3 | 4 }) {
  return (
    <div className={cn('grid gap-3 sm:grid-cols-2', columns === 3 && 'lg:grid-cols-3', columns === 4 && 'lg:grid-cols-4')}>
      {specs.map((spec) => (
        <Input
          key={spec.key}
          label={spec.unit ? `${spec.label} (${spec.unit})` : spec.label}
          type="number"
          inputMode="decimal"
          step={spec.step ?? 'any'}
          min={spec.min}
          max={spec.max}
          value={values[spec.key] ?? ''}
          onChange={(event) => onChange(spec.key, event.target.value)}
        />
      ))}
    </div>
  )
}

export function DateInput({ label, value, onChange, max, required = true }: { label: string; value: string; onChange: (value: string) => void; max?: string; required?: boolean }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium text-slate-700 dark:text-slate-200">{label}</span>
      <DateField aria-label={label} value={value} max={max} required={required} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

/** Edit and delete buttons for one saved record. */
export function EntryActions({ id, onEdit, confirmText }: { id: string; onEdit?: () => void; confirmText: string }) {
  const { t } = useTranslation()
  const remove = useRemoveToolEntry()
  return (
    <span className="inline-flex gap-1">
      {onEdit ? (
        <Button variant="ghost" size="icon" aria-label={t('common.edit')} onClick={onEdit}>
          <Pencil className="size-4" aria-hidden />
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('common.delete')}
        disabled={remove.isPending}
        onClick={() => {
          if (window.confirm(confirmText)) {
            remove.mutate(id, {
              onSuccess: () => toast.success(t('common.deleted')),
              onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
            })
          }
        }}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </span>
  )
}

/** One value with its label, as shown in the summary tiles. */
export function Stat({ label, value, unit, tone }: { label: string; value: ReactNode; unit?: string; tone?: 'high' | 'low' }) {
  return (
    <div className={cn(
      'rounded-xl border p-3',
      tone === 'high' ? 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950' : 'border-slate-200 dark:border-slate-700',
    )}
    >
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={cn('mt-1 text-lg font-semibold tabular-nums', tone === 'high' && 'text-rose-700 dark:text-rose-300')}>
        {value ?? '—'} {unit && value != null && value !== '—' ? <span className="text-xs font-normal text-slate-500">{unit}</span> : null}
      </dd>
    </div>
  )
}

export function FormFooter({ pending, disabled }: { pending: boolean; disabled?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex justify-end">
      <Button type="submit" disabled={pending || disabled}>{t('common.save')}</Button>
    </div>
  )
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate-500">{children}</p>
}

/** A labelled checkbox that saves as soon as it is ticked. */
export function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn('inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm', checked ? 'border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200' : 'border-slate-200 dark:border-slate-700')}>
      <input type="checkbox" className="size-4 accent-teal-700" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  )
}
