import { useId, useState } from 'react'
import { useWatch, type UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Input } from '../../../components/ui/Input.tsx'
import { useDrugs } from '../../../hooks/use-clinic.ts'
import type { ClinicDrug, PrescriptionFormValues } from '../../../types/prescription.types.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'
import { foldText } from '../../../utils/search-text.ts'

/** Brand names starting with what was typed come first, then active ingredients; the clinic's usual drugs lead each. */
function search(drugs: ClinicDrug[], query: string) {
  const needle = foldText(query)
  if (!needle) return []
  const shown = drugs.filter((drug) => !drug.hidden)
  const byBrand = shown.filter((drug) => foldText(drug.name).startsWith(needle))
  const byIngredient = shown.filter(
    (drug) => !foldText(drug.name).startsWith(needle) && foldText(drug.ingredient).split(/[\s/+,-]+/).some((word) => word.startsWith(needle)),
  )
  return [...byBrand, ...byIngredient].slice(0, 12)
}

type Props = { form: UseFormReturn<PrescriptionFormValues>; index: number }

/** The drug name, suggesting drugs from the clinic's list as the doctor types. */
export function DrugNameField({ form, index }: Props) {
  const { t } = useTranslation()
  const listId = useId()
  const drugs = useDrugs().data ?? []
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const name = `items.${index}.drugName` as const
  const value = useWatch({ control: form.control, name }) ?? ''
  const field = form.register(name)
  const matches = open ? search(drugs, value) : []

  function pick(drug: ClinicDrug) {
    form.setValue(name, drug.name, { shouldValidate: true, shouldDirty: true })
    form.setValue(`items.${index}.strength`, drug.strength, { shouldDirty: true })
    form.setValue(`items.${index}.form`, drug.form, { shouldDirty: true })
    // What the doctor usually writes for it, when set.
    for (const key of ['dose', 'frequency', 'duration', 'instructions'] as const) {
      if (drug[key]) form.setValue(`items.${index}.${key}`, drug[key], { shouldValidate: key !== 'instructions', shouldDirty: true })
    }
    setOpen(false)
  }

  return (
    <div className="relative">
      <Input
        label={t('prescriptions.drugName')}
        required
        autoComplete="off"
        role="combobox"
        aria-expanded={matches.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        error={fieldError(t, form.formState.errors.items?.[index]?.drugName?.message)}
        {...field}
        onChange={(event) => {
          void field.onChange(event)
          setOpen(true)
          setActive(0)
        }}
        onBlur={(event) => {
          void field.onBlur(event)
          setOpen(false)
        }}
        onKeyDown={(event) => {
          if (!matches.length) return
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setActive((current) => (current + 1) % matches.length)
          } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            setActive((current) => (current - 1 + matches.length) % matches.length)
          } else if (event.key === 'Enter') {
            event.preventDefault()
            pick(matches[active])
          } else if (event.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {matches.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {matches.map((drug, position) => (
            <li
              key={drug.id}
              role="option"
              aria-selected={position === active}
              className={cn('cursor-pointer px-3 py-2 text-sm', position === active && 'bg-teal-50 dark:bg-teal-950')}
              onMouseEnter={() => setActive(position)}
              onMouseDown={(event) => {
                event.preventDefault()
                pick(drug)
              }}
            >
              <span dir="ltr" className="font-medium">{[drug.name, drug.strength].filter(Boolean).join(' ')}</span>
              <span className="block text-xs text-slate-500">{[drug.ingredient, drug.form].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
