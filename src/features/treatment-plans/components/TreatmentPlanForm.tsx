import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { usePatients, useSaveTreatmentPlan } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { planStatuses, type TreatmentPlan, type TreatmentPlanFormValues } from '../../../types/treatment-plan.types.ts'
import { fieldError } from '../../../utils/forms.ts'
import { fullName } from '../../../utils/people.ts'
import { todayIso } from '../../../utils/formatDate.ts'

const schema = z.object({
  patientId: z.string().min(1, 'required'),
  focus: z.string().trim().min(2, 'min'),
  goals: z.string().trim().min(2, 'min'),
  interventions: z.string(),
  frequency: z.string().trim().min(2, 'min'),
  startDate: z.string().min(1, 'required'),
  reviewDate: z.string().min(1, 'required'),
  status: z.enum(planStatuses),
  notes: z.string(),
})

function today() {
  return todayIso()
}

export function TreatmentPlanForm({ plan, onDone }: { plan?: TreatmentPlan; onDone: () => void }) {
  const { t } = useTranslation()
  const patients = usePatients()
  const save = useSaveTreatmentPlan()
  const form = useForm<TreatmentPlanFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      patientId: plan?.patientId ?? '',
      focus: plan?.focus ?? '',
      goals: plan?.goals.join('\n') ?? '',
      interventions: plan?.interventions ?? '',
      frequency: plan?.frequency ?? '',
      startDate: plan?.startDate ?? today(),
      reviewDate: plan?.reviewDate ?? '',
      status: plan?.status ?? 'active',
      notes: plan?.notes ?? '',
    },
  })
  const errors = form.formState.errors

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={form.handleSubmit((values) => save.mutate({ values, id: plan?.id }, {
        onSuccess: () => {
          toast.success(t('treatmentPlans.saved'))
          onDone()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      }))}
      noValidate
    >
      <div className="sm:col-span-2">
        <Select label={t('common.patient')} searchable options={[{ value: '', label: t('common.select') }, ...(patients.data ?? []).filter((patient) => !patient.deleted || patient.id === form.getValues('patientId')).map((patient) => ({ value: patient.id, label: fullName(patient) }))]} error={fieldError(t, form.formState.errors.patientId?.message)} required {...form.register('patientId')} />
      </div>
      <div className="sm:col-span-2">
        <Textarea label={t('treatmentPlans.focus')} rows={2} error={fieldError(t, errors.focus?.message)} required {...form.register('focus')} />
      </div>
      <div className="sm:col-span-2">
        <Textarea label={t('treatmentPlans.goals')} placeholder={t('treatmentPlans.goalsHint')} error={fieldError(t, errors.goals?.message)} required {...form.register('goals')} />
      </div>
      <div className="sm:col-span-2">
        <Textarea label={t('treatmentPlans.interventions')} {...form.register('interventions')} />
      </div>
      <Input label={t('treatmentPlans.frequency')} placeholder={t('treatmentPlans.frequencyHint')} error={fieldError(t, errors.frequency?.message)} required {...form.register('frequency')} />
      <Select label={t('common.status')} options={planStatuses.map((status) => ({ value: status, label: t(`status.${status}`) }))} {...form.register('status')} />
      <Input label={t('treatmentPlans.startDate')} type="date" error={fieldError(t, errors.startDate?.message)} required {...form.register('startDate')} />
      <Input label={t('treatmentPlans.reviewDate')} type="date" error={fieldError(t, errors.reviewDate?.message)} required {...form.register('reviewDate')} />
      <div className="sm:col-span-2">
        <Textarea label={t('common.notes')} rows={2} {...form.register('notes')} />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
      </div>
    </form>
  )
}
