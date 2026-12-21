import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { useIssuePrescription, usePatients } from '../../../hooks/use-clinic.ts'
import {
  emptyPrescriptionItem,
  type Prescription,
  type PrescriptionFormValues,
} from '../../../types/prescription.types.ts'
import { fieldError } from '../../../utils/forms.ts'
import { findName, fullName } from '../../../utils/people.ts'
import { todayIso } from '../../../utils/formatDate.ts'
import { DrugNameField } from './DrugNameField.tsx'
import { DoseByWeight } from './DoseByWeight.tsx'
import { allergyHit, allergyList } from '../allergy-check.ts'
import { useGrowth, useSpecialtyTool } from '../../../hooks/use-specialty-tools.ts'

const item = z.object({
  drugName: z.string().trim().min(2, 'min'),
  strength: z.string(),
  form: z.string(),
  dose: z.string().trim().min(1, 'required'),
  frequency: z.string().trim().min(1, 'required'),
  duration: z.string().trim().min(1, 'required'),
  instructions: z.string(),
})

const schema = z.object({
  patientId: z.string().min(1, 'required'),
  recordId: z.string(),
  date: z.string().min(1, 'required'),
  items: z.array(item).min(1),
  diagnosis: z.string().max(300),
  notes: z.string(),
})

type PrescriptionFormProps = {
  patientId?: string
  recordId?: string
  /** Starts the diagnosis field, e.g. from the visit's note. */
  diagnosis?: string
  /** Runs first and gives the record to attach it to, e.g. saving a new session note. */
  beforeSave?: () => Promise<string>
  onDone: (saved?: Prescription) => void
}

// Issues a new prescription. The prescriber is always the signed-in
// doctor; the server rejects anyone else.
export function PrescriptionForm({ patientId, recordId, diagnosis, beforeSave, onDone }: PrescriptionFormProps) {
  const { t } = useTranslation()
  const patients = usePatients()
  const issue = useIssuePrescription()
  const form = useForm<PrescriptionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      patientId: patientId ?? '',
      recordId: recordId ?? '',
      date: todayIso(),
      items: [emptyPrescriptionItem()],
      diagnosis: (diagnosis ?? '').slice(0, 300),
      notes: '',
    },
  })
  const items = useFieldArray({ control: form.control, name: 'items' })
  const errors = form.formState.errors
  // Children with a recorded weight (growth tool) get a dose-by-weight helper on each drug.
  const chosenPatient = useWatch({ control: form.control, name: 'patientId' })
  const allergiesText = patients.data?.find((patient) => patient.id === chosenPatient)?.allergies ?? ''
  const allergies = allergyList(allergiesText)
  const drugNames = useWatch({ control: form.control, name: 'items' })?.map((entry) => entry?.drugName ?? '') ?? []
  const growthOn = useSpecialtyTool('growth')
  const growth = useGrowth(chosenPatient, growthOn)
  const weightKg = growthOn ? ([...(growth.data?.entries ?? [])].reverse().find((entry) => entry.weightKg != null)?.weightKg ?? null) : null

  const [preparing, setPreparing] = useState(false)

  async function onSubmit(values: PrescriptionFormValues) {
    if (beforeSave) {
      setPreparing(true)
      try {
        values = { ...values, recordId: await beforeSave() }
      } catch (error) {
        toast.error(getApiErrorMessage(error, t('common.errorMessage')))
        return
      } finally {
        setPreparing(false)
      }
    }
    issue.mutate(values, {
      onSuccess: (saved) => {
        toast.success(t('prescriptions.saved'))
        onDone(saved)
      },
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    })
  }

  return (
    <form className="space-y-5" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        {patientId ? (
          <div className="text-sm">
            <p className="font-medium text-slate-700 dark:text-slate-200">{t('common.patient')}</p>
            <p className="mt-2">{findName(patients.data, patientId)}</p>
          </div>
        ) : (
          <Select
            label={t('common.patient')}
            searchable
            searchLabel={t('prescriptions.searchPatient')}
            options={[{ value: '', label: t('common.select') }, ...(patients.data ?? []).filter((patient) => !patient.deleted).map((patient) => ({ value: patient.id, label: fullName(patient) }))]}
            error={fieldError(t, form.formState.errors.patientId?.message)}
            required {...form.register('patientId')}
          />
        )}
        <Input label={t('common.date')} type="date" error={fieldError(t, errors.date?.message)} required {...form.register('date')} />
        <div className="sm:col-span-2">
          <Input label={t('prescriptions.diagnosis')} dir="auto" maxLength={300} {...form.register('diagnosis')} />
        </div>
      </div>

      {allergiesText ? (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          {t('patients.allergiesAlert', { list: allergiesText })}
        </p>
      ) : null}

      <div className="space-y-3">
        {items.fields.map((field, index) => (
          <fieldset key={field.id} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-6 dark:border-slate-700">
            <legend className="px-1 text-sm font-semibold">{t('prescriptions.medication', { number: index + 1 })}</legend>
            <div className="sm:col-span-3">
              <DrugNameField form={form} index={index} />
              {allergies.length && allergyHit(drugNames[index] ?? '', allergies) ? (
                <p role="alert" className="mt-1 flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  <TriangleAlert className="size-3.5" aria-hidden />
                  {t('prescriptions.allergyWarning', { allergy: allergyHit(drugNames[index] ?? '', allergies) })}
                </p>
              ) : null}
            </div>
            <div className="sm:col-span-2">
              <Input label={t('prescriptions.strength')} placeholder="50 mg" dir="ltr" className="text-end" {...form.register(`items.${index}.strength`)} />
            </div>
            <Input label={t('prescriptions.form')} placeholder={t('prescriptions.formHint')} {...form.register(`items.${index}.form`)} />
            <div className="sm:col-span-2">
              <Input label={t('prescriptions.dose')} placeholder={t('prescriptions.doseHint')} error={fieldError(t, errors.items?.[index]?.dose?.message)} required {...form.register(`items.${index}.dose`)} />
            </div>
            {weightKg != null ? (
              <div className="sm:col-span-6">
                <DoseByWeight form={form} index={index} weightKg={weightKg} />
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <Input label={t('prescriptions.frequency')} placeholder={t('prescriptions.frequencyHint')} error={fieldError(t, errors.items?.[index]?.frequency?.message)} required {...form.register(`items.${index}.frequency`)} />
            </div>
            <div className="sm:col-span-2">
              <Input label={t('prescriptions.duration')} placeholder={t('prescriptions.durationHint')} error={fieldError(t, errors.items?.[index]?.duration?.message)} required {...form.register(`items.${index}.duration`)} />
            </div>
            <div className="sm:col-span-5">
              <Input label={t('prescriptions.instructions')} {...form.register(`items.${index}.instructions`)} />
            </div>
            <div className="flex items-end">
              <Button variant="ghost" size="sm" disabled={items.fields.length === 1} onClick={() => items.remove(index)} aria-label={t('prescriptions.removeMedication')}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
          </fieldset>
        ))}
        <Button variant="secondary" size="sm" onClick={() => items.append(emptyPrescriptionItem())} disabled={items.fields.length >= 20}>
          <Plus className="size-4" aria-hidden />
          {t('prescriptions.addMedication')}
        </Button>
      </div>

      <Textarea label={t('prescriptions.notes')} rows={2} {...form.register('notes')} />

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => onDone()}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={issue.isPending || preparing}>{issue.isPending || preparing ? t('common.saving') : t('prescriptions.issue')}</Button>
      </div>
    </form>
  )
}
