import { zodResolver } from '@hookform/resolvers/zod'
import type { TFunction } from 'i18next'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useDoctors, useHasTherapists, useMyClinicRole, usePatients, useSavePatient } from '../../../hooks/use-clinic.ts'
import { useContracts } from '../../../hooks/use-contracts.ts'
import { maritalStatuses, patientTitles, referralSources, specialDiscountKinds, type Patient, type PatientFormValues, type SpecialDiscountKind } from '../../../types/patient.types.ts'
import { fullName } from '../../../utils/people.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'
import { ageFromBirth, birthFromAge } from '../../../utils/age.ts'
import { useAgeInsteadOfBirth } from '../../../hooks/use-specialty-tools.ts'

const baseSchema = z.object({
  firstName: z.string().trim().min(2, 'min'),
  lastName: z.string().trim().min(2, 'min'),
  email: z.string().trim().email('email').or(z.literal('')),
  phone: z.string().trim().min(8, 'phone'),
  dateOfBirth: z.string(),
  ageText: z.string().trim(),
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
  title: z.enum(['', ...patientTitles]),
  secondPhone: z.string().trim().max(30).refine((value) => value === '' || value.replace(/\D/g, '').length >= 8, 'phone'),
  nationality: z.string().trim().max(60),
  maritalStatus: z.enum(['', ...maritalStatuses]),
  occupation: z.string().trim().max(120),
  allergies: z.string().trim().max(300),
  primaryDoctorId: z.string(),
  primaryTherapistId: z.string(),
  tagsText: z.string().max(400),
  insuranceCompany: z.string().trim().max(120),
  insuranceNumber: z.string().trim().max(60),
  contractId: z.string(),
  referralDetails: z.string().trim().max(300),
  referredByPatientId: z.string(),
})

/** The form keeps tags as one comma-separated line. */
type FormValues = Omit<PatientFormValues, 'tags'> & { tagsText: string; ageText: string }

// Birth date and gender are required, except that an imported patient who
// has none yet can still be edited without them.
function schemaFor(patient: Patient | undefined, byAge: boolean) {
  return baseSchema.superRefine((values, context) => {
    const optional = Boolean(patient && !patient.dateOfBirth)
    if (byAge) {
      const age = Number(values.ageText)
      if (values.ageText ? !Number.isInteger(age) || age < 0 || age > 120 : !optional) {
        context.addIssue({ code: 'custom', path: ['ageText'], message: 'required' })
      }
    } else if (!values.dateOfBirth && !optional) {
      context.addIssue({ code: 'custom', path: ['dateOfBirth'], message: 'required' })
    }
    if (!values.gender && !(patient && !patient.gender)) {
      context.addIssue({ code: 'custom', path: ['gender'], message: 'required' })
    }
    if (values.referralSource === 'friend' && !values.referredByPatientId) {
      context.addIssue({ code: 'custom', path: ['referredByPatientId'], message: 'required' })
    }
  })
}

function defaults(patient: Patient | undefined, translate: TFunction): FormValues {
  return {
    title: patient?.title ?? '',
    secondPhone: patient?.secondPhone ?? '',
    nationality: patient?.nationality ?? (patient ? '' : translate('patients.defaultNationality')),
    maritalStatus: patient?.maritalStatus ?? '',
    occupation: patient?.occupation ?? '',
    allergies: patient?.allergies ?? '',
    primaryDoctorId: patient?.primaryDoctorId ?? '',
    primaryTherapistId: patient?.primaryTherapistId ?? '',
    tagsText: (patient?.tags ?? []).join('، '),
    insuranceCompany: patient?.insuranceCompany ?? '',
    insuranceNumber: patient?.insuranceNumber ?? '',
    contractId: patient?.contractId ?? '',
    referralDetails: patient?.referralDetails ?? '',
    referredByPatientId: patient?.referredByPatientId ?? '',
    firstName: patient?.firstName ?? '',
    lastName: patient?.lastName ?? '',
    email: patient?.email ?? '',
    phone: patient?.phone ?? '',
    dateOfBirth: patient?.dateOfBirth ?? '',
    ageText: patient?.dateOfBirth ? String(ageFromBirth(patient.dateOfBirth) ?? '') : '',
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
  onSaved: (saved?: Patient) => void
  onCancel: () => void
}

const sectionClass = 'grid gap-4 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-700'
const legendClass = 'px-1 text-sm font-semibold'

export function PatientForm({ patient, onSaved, onCancel }: PatientFormProps) {
  const { t } = useTranslation()
  const save = useSavePatient()
  const doctors = useDoctors()
  const showTherapist = useHasTherapists() || Boolean(patient?.primaryTherapistId)
  const contracts = useContracts()
  // Stopped contracts stay listed only for a patient already on one.
  const contractOptions = (contracts.data ?? [])
    .filter((item) => item.active || item.id === patient?.contractId)
    .map((item) => ({ value: item.id, label: item.name }))
  const patients = usePatients()
  const byAge = useAgeInsteadOfBirth()
  const form = useForm<FormValues>({
    resolver: zodResolver(schemaFor(patient, byAge)),
    defaultValues: defaults(patient, t),
  })
  const errors = form.formState.errors
  // The owner can mark a new patient as a VIP or colleague right away; later it is set on the file.
  const myRole = useMyClinicRole()
  const canSetSpecial = !patient && (myRole === 'owner' || myRole === 'admin')
  const [specialKind, setSpecialKind] = useState<SpecialDiscountKind | ''>('')
  const [specialType, setSpecialType] = useState<'percent' | 'fixed'>('percent')
  const [specialValue, setSpecialValue] = useState('')
  const [specialNote, setSpecialNote] = useState('')
  const [specialError, setSpecialError] = useState<'note' | 'value' | ''>('')
  const referralSource = form.watch('referralSource')
  const friends = [...(patients.data ?? [])]
    .filter((item) => item.id !== patient?.id)
    .sort((a, b) => fullName(a).localeCompare(fullName(b)))

  function onSubmit({ tagsText, ageText, referralDetails, referredByPatientId, referralSource: source, ...rest }: FormValues) {
    const amount = Number(specialValue) || 0
    if (canSetSpecial && specialKind) {
      // Same rules as the server: a VIP says why; a colleague or other needs an amount; a percentage is at most 100.
      if (specialKind === 'vip' && !specialNote.trim()) return setSpecialError('note')
      if ((specialKind !== 'vip' && amount <= 0) || (specialType === 'percent' && amount > 100) || amount < 0) return setSpecialError('value')
    }
    setSpecialError('')
    const values: PatientFormValues = {
      ...rest,
      ...(byAge ? { dateOfBirth: ageText ? birthFromAge(Number(ageText), patient?.dateOfBirth) : rest.dateOfBirth } : {}),
      referralSource: source,
      referralDetails: source === 'friend' ? '' : referralDetails,
      referredByPatientId: source === 'friend' ? referredByPatientId : '',
      tags: tagsText.split(/[,،]/).map((tag) => tag.trim()).filter(Boolean),
      ...(canSetSpecial && specialKind ? { specialDiscount: { kind: specialKind, type: specialType, value: amount, note: specialNote.trim() } } : {}),
    }
    save.mutate(
      { values, id: patient?.id },
      {
        onSuccess: (result) => {
          toast.success(t('patients.saved'))
          onSaved(result)
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t('patients.sections.details')}</legend>
        <Input
          label={t('patients.fileNumber')}
          readOnly
          value={patient?.fileNumber ? String(patient.fileNumber) : ''}
          placeholder={patient ? '—' : t('patients.fileNumberAuto')}
        />
        <Select
          label={t('patients.honorific')}
          options={[{ value: '', label: '—' }, ...patientTitles.map((value) => ({ value, label: t(`patients.honorifics.${value}`) }))]}
          {...form.register('title')}
        />
        <Input label={t('patients.firstName')} error={fieldError(t, errors.firstName?.message)} required {...form.register('firstName')} />
        <Input label={t('patients.lastName')} error={fieldError(t, errors.lastName?.message)} required {...form.register('lastName')} />
        <Input label={t('common.phone')} dir="ltr" error={fieldError(t, errors.phone?.message)} required {...form.register('phone')} />
        <Input label={t('patients.secondPhone')} dir="ltr" error={fieldError(t, errors.secondPhone?.message)} {...form.register('secondPhone')} />
        {byAge ? (
          <Input label={t('patients.age')} type="number" inputMode="numeric" min={0} max={120} error={fieldError(t, errors.ageText?.message)} required={!(patient && !patient.dateOfBirth)} {...form.register('ageText')} />
        ) : (
          <Input label={t('patients.dateOfBirth')} type="date" confirmDate error={fieldError(t, errors.dateOfBirth?.message)} required {...form.register('dateOfBirth')} />
        )}
        <Select
          label={t('common.gender')}
          options={[
            ...(patient && !patient.gender ? [{ value: '', label: '—' }] : []),
            { value: 'female', label: t('common.female') },
            { value: 'male', label: t('common.male') },
          ]}
          error={fieldError(t, errors.gender?.message)}
          required {...form.register('gender')}
        />
        <Input label={t('common.email')} type="email" dir="ltr" error={fieldError(t, errors.email?.message)} {...form.register('email')} />
        <Input label={t('patients.nationality')} {...form.register('nationality')} />
        <Input label={t('patients.nationalId')} dir="ltr" {...form.register('nationalId')} />
        <Select
          label={t('patients.maritalStatus')}
          options={[{ value: '', label: '—' }, ...maritalStatuses.map((value) => ({ value, label: t(`patients.marital.${value}`) }))]}
          {...form.register('maritalStatus')}
        />
        <Input label={t('patients.occupation')} {...form.register('occupation')} />
        <Input label={t('patients.allergies')} placeholder={t('patients.allergiesHint')} {...form.register('allergies')} />
        <Select
          label={t('patients.primaryDoctor')}
          options={[{ value: '', label: '—' }, ...(doctors.data ?? []).filter((doctor) => !doctor.deleted || doctor.id === patient?.primaryDoctorId || doctor.id === patient?.primaryTherapistId).map((doctor) => ({ value: doctor.id, label: fullName(doctor) }))]}
          {...form.register('primaryDoctorId')}
        />
        {showTherapist ? <Select
          label={t('patients.primaryTherapist')}
          options={[{ value: '', label: '—' }, ...(doctors.data ?? []).filter((doctor) => !doctor.deleted || doctor.id === patient?.primaryDoctorId || doctor.id === patient?.primaryTherapistId).map((doctor) => ({ value: doctor.id, label: fullName(doctor) }))]}
          {...form.register('primaryTherapistId')}
        /> : null}
        <Select
          label={t('common.status')}
          options={[
            { value: 'active', label: t('common.active') },
            { value: 'inactive', label: t('common.inactive') },
          ]}
          {...form.register('status')}
        />
        <div className="sm:col-span-2 lg:col-span-3">
          <Input label={t('patients.address')} {...form.register('address')} />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <Input label={t('patients.tags')} placeholder={t('patients.tagsHint')} {...form.register('tagsText')} />
        </div>
      </fieldset>

      {canSetSpecial ? (
        <fieldset className={sectionClass}>
          <legend className={legendClass}>{t('patients.specialDiscount.section')}</legend>
          <Select
            label={t('patients.specialDiscount.kind')}
            value={specialKind}
            options={[
              { value: '', label: t('patients.specialDiscount.regular') },
              ...specialDiscountKinds.map((item) => ({ value: item, label: t(`patients.specialDiscount.kinds.${item}`) })),
            ]}
            onChange={(event) => {
              setSpecialKind(event.target.value as SpecialDiscountKind | '')
              setSpecialError('')
            }}
          />
          {specialKind ? (
            <>
              <Select
                label={t('patients.specialDiscount.type')}
                value={specialType}
                options={[
                  { value: 'percent', label: t('patients.specialDiscount.percent') },
                  { value: 'fixed', label: t('patients.specialDiscount.fixed') },
                ]}
                onChange={(event) => setSpecialType(event.target.value as 'percent' | 'fixed')}
              />
              <Input
                label={specialType === 'percent' ? t('patients.specialDiscount.percentValue') : t('patients.specialDiscount.fixedValue')}
                type="number"
                min={0}
                max={specialType === 'percent' ? 100 : undefined}
                value={specialValue}
                error={specialError === 'value' ? fieldError(t, 'required') : undefined}
                onChange={(event) => setSpecialValue(event.target.value)}
              />
              <div className="sm:col-span-2 lg:col-span-3">
                <Textarea
                  label={specialKind === 'vip' ? t('patients.specialDiscount.vipReason') : t('patients.specialDiscount.note')}
                  required={specialKind === 'vip'}
                  rows={2}
                  value={specialNote}
                  error={specialError === 'note' ? fieldError(t, 'required') : undefined}
                  onChange={(event) => setSpecialNote(event.target.value)}
                />
              </div>
            </>
          ) : null}
        </fieldset>
      ) : null}

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t('patients.sections.referral')}</legend>
        <Select
          label={t('patients.referralSource')}
          options={[
            { value: '', label: t('patients.referralUnknown') },
            ...referralSources.map((value) => ({ value, label: t(`patients.referral.${value}`) })),
          ]}
          {...form.register('referralSource')}
        />
        <div className="sm:col-span-1 lg:col-span-2">
          {referralSource === 'friend' ? (
            <Select
              label={t('patients.referringPatient')}
              options={[
                { value: '', label: t('common.select') },
                ...friends.map((item) => ({
                  value: item.id,
                  label: item.fileNumber ? `#${item.fileNumber} ${fullName(item)}` : fullName(item),
                })),
              ]}
              error={fieldError(t, errors.referredByPatientId?.message)}
              {...form.register('referredByPatientId')}
            />
          ) : (
            <Input label={t('patients.referralDetails')} placeholder={t('patients.referralDetailsHint')} {...form.register('referralDetails')} />
          )}
        </div>
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t('patients.sections.insurance')}</legend>
        {contractOptions.length ? (
          <Select
            label={t('contracts.payer')}
            options={[{ value: '', label: t('contracts.cash') }, ...contractOptions]}
            {...form.register('contractId')}
          />
        ) : (
          <Input label={t('patients.insuranceCompany')} {...form.register('insuranceCompany')} />
        )}
        <Input label={t('patients.insuranceNumber')} dir="ltr" {...form.register('insuranceNumber')} />
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t('patients.emergencyContact')}</legend>
        <Input label={t('patients.contactName')} {...form.register('emergencyContact.name')} />
        <Input label={t('patients.relationship')} placeholder={t('patients.relationshipHint')} {...form.register('emergencyContact.relationship')} />
        <Input
          label={t('common.phone')}
          dir="ltr"
          error={fieldError(t, errors.emergencyContact?.phone?.message)}
          {...form.register('emergencyContact.phone')}
        />
      </fieldset>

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
