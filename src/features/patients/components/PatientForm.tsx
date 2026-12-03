import { zodResolver } from '@hookform/resolvers/zod'
import type { TFunction } from 'i18next'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useSavePatient } from '../../../hooks/use-clinic.ts'
import { referralSources, type Patient, type PatientFormValues } from '../../../types/patient.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'

const baseSchema = z.object({
  firstName: z.string().trim().min(2, 'min'),
  lastName: z.string().trim().min(2, 'min'),
  email: z.string().trim().email('email').or(z.literal('')),
  phone: z.string().trim().min(8, 'phone'),
  dateOfBirth: z.string(),
  gender: z.enum(['', 'female', 'male']),
  status: z.enum(['active', 'inactive']),
  notes: z.string(),
  address: z.string().trim().max(300),
  nationalId: z.string().trim().max(30),
  emergencyContact: z.object({
    name: z.string().trim().max(120),
    relationship: z.string().trim().max(60),
    phone: z.string().trim().max(30).refine((value) => value === '' || value.replace(/\D/g, '').length >= 8, 'phone'),
  }),
  referralSource: z.enum(['', ...referralSources]),
})

// Birth date and gender are required, except that an imported patient who
// has none yet can still be edited without them.
function schemaFor(patient: Patient | undefined) {
  return baseSchema.superRefine((values, context) => {
    if (!values.dateOfBirth && !(patient && !patient.dateOfBirth)) {
      context.addIssue({ code: 'custom', path: ['dateOfBirth'], message: 'required' })
    }
    if (!values.gender && !(patient && !patient.gender)) {
      context.addIssue({ code: 'custom', path: ['gender'], message: 'required' })
    }
  })
}

function defaults(patient: Patient | undefined, translate: TFunction): PatientFormValues {
  return {
    firstName: patient?.firstName ?? '',
    lastName: patient?.lastName ?? '',
    email: patient?.email ?? '',
    phone: patient?.phone ?? '',
    dateOfBirth: patient?.dateOfBirth ?? '',
    gender: patient ? patient.gender : 'female',
    status: patient?.status ?? 'active',
    notes: patient ? contentText(translate, patient.notesKey, patient.notes) : '',
    address: patient?.address ?? '',
    nationalId: patient?.nationalId ?? '',
    emergencyContact: patient?.emergencyContact ?? { name: '', relationship: '', phone: '' },
    referralSource: patient?.referralSource ?? '',
  }
}

type PatientFormProps = {
  patient?: Patient
  onSaved: () => void
  onCancel: () => void
}

export function PatientForm({ patient, onSaved, onCancel }: PatientFormProps) {
  const { t } = useTranslation()
  const save = useSavePatient()
  const form = useForm<PatientFormValues>({
    resolver: zodResolver(schemaFor(patient)),
    defaultValues: defaults(patient, t),
  })

  function onSubmit(values: PatientFormValues) {
    save.mutate(
      { values, id: patient?.id },
      {
        onSuccess: () => {
          toast.success(t('patients.saved'))
          onSaved()
        },
        onError: () => toast.error(t('common.errorMessage')),
      },
    )
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Input label={t('patients.firstName')} error={fieldError(t, form.formState.errors.firstName?.message)} {...form.register('firstName')} />
      <Input label={t('patients.lastName')} error={fieldError(t, form.formState.errors.lastName?.message)} {...form.register('lastName')} />
      <Input label={t('common.email')} type="email" error={fieldError(t, form.formState.errors.email?.message)} {...form.register('email')} />
      <Input label={t('common.phone')} error={fieldError(t, form.formState.errors.phone?.message)} {...form.register('phone')} />
      <Input label={t('patients.dateOfBirth')} type="date" error={fieldError(t, form.formState.errors.dateOfBirth?.message)} {...form.register('dateOfBirth')} />
      <Select
        label={t('common.gender')}
        options={[
          ...(patient && !patient.gender ? [{ value: '', label: '—' }] : []),
          { value: 'female', label: t('common.female') },
          { value: 'male', label: t('common.male') },
        ]}
        error={fieldError(t, form.formState.errors.gender?.message)}
        {...form.register('gender')}
      />
      <Select
        label={t('common.status')}
        options={[
          { value: 'active', label: t('common.active') },
          { value: 'inactive', label: t('common.inactive') },
        ]}
        {...form.register('status')}
      />
      <Input label={t('patients.nationalId')} {...form.register('nationalId')} />
      <Select
        label={t('patients.referralSource')}
        options={[
          { value: '', label: t('patients.referralUnknown') },
          ...referralSources.map((value) => ({ value, label: t(`patients.referral.${value}`) })),
        ]}
        {...form.register('referralSource')}
      />
      <div className="sm:col-span-2">
        <Input label={t('patients.address')} {...form.register('address')} />
      </div>
      <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-3 dark:border-slate-700">
        <legend className="px-1 text-sm font-semibold">{t('patients.emergencyContact')}</legend>
        <Input label={t('patients.contactName')} {...form.register('emergencyContact.name')} />
        <Input label={t('patients.relationship')} placeholder={t('patients.relationshipHint')} {...form.register('emergencyContact.relationship')} />
        <Input
          label={t('common.phone')}
          error={fieldError(t, form.formState.errors.emergencyContact?.phone?.message)}
          {...form.register('emergencyContact.phone')}
        />
      </fieldset>
      <div className="sm:col-span-2">
        <Textarea label={t('common.notes')} {...form.register('notes')} />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? t('common.saving') : t('common.save')}
        </Button>
      </div>
    </form>
  )
}
