import { useEffect, useId, useState } from 'react'
import { useWatch, type UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Input } from '../../../components/ui/Input.tsx'
import { useClinicFeature } from '../../../hooks/use-clinic.ts'
import type { PrescriptionFormValues } from '../../../types/prescription.types.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'

/** [brand name, active ingredient, strength, form] */
type Drug = [string, string, string, string]

let catalog: Promise<Drug[]> | null = null
const loadCatalog = () => (catalog ??= import('../data/psychiatry-drugs.json').then((module) => module.default as Drug[]))

/** Brand names starting with what was typed come first, then active ingredients. */
function search(drugs: Drug[], query: string) {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const byBrand = drugs.filter(([name]) => name.toLowerCase().startsWith(needle))
  const byIngredient = drugs.filter(
    ([name, ingredient]) => !name.toLowerCase().startsWith(needle) && ingredient.toLowerCase().split(/[\s/+,-]+/).some((word) => word.startsWith(needle)),
  )
  return [...byBrand, ...byIngredient].slice(0, 12)
}

type Props = { form: UseFormReturn<PrescriptionFormValues>; index: number }

/** The drug name, suggesting drugs from the psychiatry list as the doctor types. */
export function DrugNameField({ form, index }: Props) {
  const { t } = useTranslation()
  const listId = useId()
  const enabled = useClinicFeature('mental-health-care')
  const [drugs, setDrugs] = useState<Drug[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const name = `items.${index}.drugName` as const
  const value = useWatch({ control: form.control, name }) ?? ''
  const field = form.register(name)
  const matches = open ? search(drugs, value) : []

  useEffect(() => {
    if (enabled) void loadCatalog().then(setDrugs)
  }, [enabled])

  function pick([drug, , strength, shape]: Drug) {
    form.setValue(name, drug, { shouldValidate: true, shouldDirty: true })
    form.setValue(`items.${index}.strength`, strength, { shouldDirty: true })
    form.setValue(`items.${index}.form`, shape, { shouldDirty: true })
    setOpen(false)
  }

  return (
    <div className="relative">
      <Input
        label={t('prescriptions.drugName')}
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
              key={`${drug[0]}-${drug[2]}-${drug[3]}`}
              role="option"
              aria-selected={position === active}
              className={cn('cursor-pointer px-3 py-2 text-sm', position === active && 'bg-teal-50 dark:bg-teal-950')}
              onMouseEnter={() => setActive(position)}
              onMouseDown={(event) => {
                event.preventDefault()
                pick(drug)
              }}
            >
              <span dir="ltr" className="font-medium">{[drug[0], drug[2]].filter(Boolean).join(' ')}</span>
              <span className="block text-xs text-slate-500">
                <span dir="ltr">{drug[1]}</span>
                {drug[3] ? ` · ${drug[3]}` : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
