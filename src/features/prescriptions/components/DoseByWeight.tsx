import { Calculator } from 'lucide-react'
import { useState } from 'react'
import { useWatch, type UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import type { PrescriptionFormValues } from '../../../types/prescription.types.ts'
import { doseForWeight, parseStrength } from '../dose-by-weight.ts'

/** Works out one dose from mg/kg and the child's last weight, and fills the dose field. */
export function DoseByWeight({ form, index, weightKg }: { form: UseFormReturn<PrescriptionFormValues>; index: number; weightKg: number }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [mgPerKg, setMgPerKg] = useState('')
  const strengthText = useWatch({ control: form.control, name: `items.${index}.strength` }) ?? ''
  const strength = parseStrength(strengthText)
  const perKg = Number(mgPerKg)
  const result = perKg > 0 && perKg <= 200 ? doseForWeight(perKg, weightKg, strength) : null
  const text = result
    ? result.ml != null
      ? t('prescriptions.byWeight.doseMl', { ml: result.ml, mg: result.mg })
      : t('prescriptions.byWeight.doseMg', { mg: result.mg })
    : ''

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline dark:text-teal-300">
        <Calculator className="size-3.5" aria-hidden />
        {t('prescriptions.byWeight.open', { weight: weightKg })}
      </button>
    )
  }

  return (
    <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3 dark:border-teal-800 dark:bg-teal-950/40">
      <p className="text-xs text-slate-600 dark:text-slate-300">{t('prescriptions.byWeight.weight', { weight: weightKg })}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label={t('prescriptions.byWeight.mgPerKg')} type="number" inputMode="decimal" step="any" min="0" max="200" dir="ltr" className="text-end" value={mgPerKg} onChange={(event) => setMgPerKg(event.target.value)} />
        <p className="self-end pb-2 text-xs text-slate-500">{strength?.ml ? <>{t('prescriptions.byWeight.fromStrength')} <span dir="ltr">{strengthText}</span></> : t('prescriptions.byWeight.noStrength')}</p>
      </div>
      {result ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-teal-800 dark:text-teal-200">{text}</p>
          <Button size="sm" onClick={() => form.setValue(`items.${index}.dose`, text, { shouldDirty: true, shouldValidate: true })}>
            {t('prescriptions.byWeight.apply')}
          </Button>
        </div>
      ) : null}
      <p className="text-xs text-slate-500">{t('prescriptions.byWeight.note')}</p>
    </div>
  )
}
