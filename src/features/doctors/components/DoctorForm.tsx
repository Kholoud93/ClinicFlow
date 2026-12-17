import { zodResolver } from '@hookform/resolvers/zod'
import type { TFunction } from 'i18next'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { WorkingHoursEditor } from '../../../components/shared/WorkingHoursEditor.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useCurrentClinic, useSaveDoctor } from '../../../hooks/use-clinic.ts'
import { clinicTypeProfile } from '../../../types/clinic-type.ts'
import type { ClinicService, Specialty } from '../../../types/catalog.types.ts'
import type { Department } from '../../../types/department.types.ts'
import type { Doctor, DoctorFormValues } from '../../../types/doctor.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { defaultWorkingHours } from '../../../utils/hours.ts'

const schema = z.object({
  firstName: z.string().trim().min(2, 'min'),
  lastName: z.string().trim().min(2, 'min'),
  nameAr: z.string().trim(),
  specialtyIds: z.array(z.string()).min(1, 'required'),
  email: z.string().trim().email('email'),
  phone: z.string().trim().min(8, 'phone'),
  status: z.enum(['active', 'on-leave']),
  yearsExperience: z.coerce.number().int('years').min(0, 'years').max(80, 'years'),
  bio: z.string(),
  serviceIds: z.array(z.string()),
  workingHours: z.array(z.object({
    day: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
    enabled: z.boolean(),
    start: z.string().regex(/^\d{2}:\d{2}$/, 'time'),
    end: z.string().regex(/^\d{2}:\d{2}$/, 'time'),
  })),
  byArrival: z.boolean(),
})

function defaults(doctor: Doctor | undefined, translate: TFunction, liveSpecialtyIds: Set<string>, clinicHours?: DoctorFormValues['workingHours']): DoctorFormValues {
  return {
    firstName: doctor?.firstName ?? '',
    lastName: doctor?.lastName ?? '',
    nameAr: doctor?.nameAr ?? '',
    // A specialty the owner deleted is dropped, so a new one has to be chosen.
    specialtyIds: (doctor?.specialtyIds ?? []).filter((id) => liveSpecialtyIds.has(id)),
    email: doctor?.email ?? '',
    phone: doctor?.phone ?? '',
    status: doctor?.status ?? 'active',
    yearsExperience: doctor?.yearsExperience ?? 0,
    bio: doctor ? contentText(translate, doctor.bioKey, doctor.bio) : '',
    serviceIds: doctor?.serviceIds ?? [],
    // A new clinician starts on the clinic's own hours.
    workingHours: doctor?.workingHours ?? (clinicHours?.length === 7 ? clinicHours : defaultWorkingHours()),
    byArrival: doctor?.byArrival ?? false,
  }
}

type DoctorFormProps = {
  doctor?: Doctor
  specialties: Specialty[]
  services: ClinicService[]
  onSaved: () => void
  onCancel: () => void
}

export function DoctorForm({ doctor, specialties: allSpecialties, services, onSaved, onCancel }: DoctorFormProps) {
  const { t } = useTranslation()
  const save = useSaveDoctor()
  const clinic = useCurrentClinic()
  const departmentOptions = clinicTypeProfile(clinic.data?.type).departments
  const specialties = allSpecialties.filter((item) => !item.deleted)
  const form = useForm<DoctorFormValues>({
    resolver: zodResolver(schema) as never,
    defaultValues: defaults(doctor, t, new Set(specialties.map((item) => item.id)), clinic.data?.workingHours),
  })
  const [department, setDepartment] = useState<Department>(
    doctor?.department ?? specialties[0]?.department ?? departmentOptions[0] ?? 'general',
  )
  const departmentSpecialties = specialties.filter((item) => item.department === department)
  const watchedServices = useWatch({ control: form.control, name: 'serviceIds' })
  const selected = useMemo(() => watchedServices ?? [], [watchedServices])
  const watchedSpecialties = useWatch({ control: form.control, name: 'specialtyIds' })
  const chosenSpecialties = useMemo(() => watchedSpecialties ?? [], [watchedSpecialties])
  const hours = useWatch({ control: form.control, name: 'workingHours' })
  const specialtyServices = services.filter(
    (item) => item.active && (chosenSpecialties.length === 0 || chosenSpecialties.includes(item.specialtyId)),
  )

  useEffect(() => {
    if (chosenSpecialties.length === 0) {
      return
    }
    const allowed = new Set(services.filter((item) => chosenSpecialties.includes(item.specialtyId)).map((item) => item.id))
    const next = selected.filter((id) => allowed.has(id))
    if (next.length !== selected.length) {
      form.setValue('serviceIds', next, { shouldValidate: true })
    }
  }, [form, selected, services, chosenSpecialties])

  function changeDepartment(next: Department) {
    setDepartment(next)
    const inDepartment = new Set(specialties.filter((item) => item.department === next).map((item) => item.id))
    form.setValue('specialtyIds', form.getValues('specialtyIds').filter((id) => inDepartment.has(id)), { shouldValidate: true })
  }

  function toggleSpecialty(id: string) {
    const next = chosenSpecialties.includes(id) ? chosenSpecialties.filter((item) => item !== id) : [...chosenSpecialties, id]
    form.setValue('specialtyIds', next, { shouldValidate: true })
  }

  function toggleService(id: string) {
    const next = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]
    form.setValue('serviceIds', next, { shouldValidate: true })
  }

  function onSubmit(values: DoctorFormValues) {
    save.mutate(
      { values, id: doctor?.id },
      {
        onSuccess: () => {
          toast.success(t('doctors.saved'))
          onSaved()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Input label={t('patients.firstName')} error={fieldError(t, form.formState.errors.firstName?.message)} required {...form.register('firstName')} />
      <Input label={t('patients.lastName')} error={fieldError(t, form.formState.errors.lastName?.message)} required {...form.register('lastName')} />
      <div className="sm:col-span-2"><Input label={t('doctors.nameAr')} dir="rtl" {...form.register('nameAr')} /></div>
      <Input label={t('common.email')} type="email" autoComplete="off" error={fieldError(t, form.formState.errors.email?.message)} required {...form.register('email')} />
      <Input label={t('common.phone')} autoComplete="off" error={fieldError(t, form.formState.errors.phone?.message)} required {...form.register('phone')} />
      {departmentOptions.length > 1 ? (
        <Select label={t('departments.label')} value={department} onChange={(event) => changeDepartment(event.target.value as Department)} options={departmentOptions.map((value) => ({ value, label: t(`departments.${value}`) }))} />
      ) : null}
      <Input
        label={t('doctors.yearsExperience')}
        type="number"
        inputMode="numeric"
        min={0}
        max={80}
        error={fieldError(t, form.formState.errors.yearsExperience?.message)}
        {...form.register('yearsExperience')}
      />
      <Select label={t('common.status')} options={[{ value: 'active', label: t('status.active') }, { value: 'on-leave', label: t('status.on-leave') }]} {...form.register('status')} />
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium">{t('doctors.specialties')}<span className="ms-0.5 text-rose-600" aria-hidden>*</span></legend>
        <p className="mt-1 text-xs text-slate-500">{t('doctors.specialtiesHint')}</p>
        {departmentSpecialties.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            {t('doctors.noSpecialtiesHint')}{' '}
            <Link className="font-medium text-teal-700" to="/app/specialties">{t('nav.specialties')}</Link>
          </p>
        ) : (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {departmentSpecialties.map((item) => (
              <label key={item.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={chosenSpecialties.includes(item.id)} onChange={() => toggleSpecialty(item.id)} />
                {contentText(t, item.nameKey, item.name)}
              </label>
            ))}
          </div>
        )}
        {form.formState.errors.specialtyIds ? (
          <p className="mt-1 text-xs text-rose-600">{t('doctors.chooseSpecialty')}</p>
        ) : null}
      </fieldset>
      <div className="sm:col-span-2">
        <p className="text-sm font-medium">{t('doctors.services')}</p>
        {specialtyServices.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            {t('doctors.noServicesHint')}{' '}
            <Link className="font-medium text-teal-700" to="/app/services">{t('nav.services')}</Link>
          </p>
        ) : (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {specialtyServices.map((service) => (
              <label key={service.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={selected.includes(service.id)} onChange={() => toggleService(service.id)} />
                {contentText(t, service.nameKey, service.name)}
              </label>
            ))}
          </div>
        )}
      </div>
      <div className="sm:col-span-2">
        <Textarea label={t('doctors.bio')} {...form.register('bio')} />
      </div>
      <div className="sm:col-span-2">
        <p className="mb-2 text-sm font-medium">{t('common.hours')}</p>
        <WorkingHoursEditor value={hours} onChange={(value) => form.setValue('workingHours', value, { shouldValidate: true })} />
        {form.formState.errors.workingHours ? <p className="mt-1 text-xs text-rose-600">{t('validation.time')}</p> : null}
        <label className="mt-3 flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4 accent-teal-700" {...form.register('byArrival')} />
          {t('doctors.byArrival')}
        </label>
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
      </div>
    </form>
  )
}
