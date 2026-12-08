import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { WorkingHoursEditor } from '../../../components/shared/WorkingHoursEditor.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import {
  SPECIALTY_PRESETS,
  defaultClinicWorkingHours,
  suggestClinicSlug,
} from '../../../services/platform-api.ts'
import { clinicTypeProfile, clinicTypes } from '../../../types/clinic-type.ts'
import { departments } from '../../../types/department.types.ts'
import type { PlatformClinicDetails, PlatformClinicFormValues, PlatformSpecialtyInput } from '../../../types/platform.types.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'
import { clinicPlans, planPrices } from '../../../utils/plans.ts'
import type { ClinicPlan } from '../../../types/clinic.types.ts'
import { todayIso } from '../../../utils/formatDate.ts'

const schema = z.object({
  name: z.string().trim().min(2, 'min'),
  slug: z.string().trim().min(2, 'slug').regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug'),
  type: z.enum(clinicTypes),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  logo: z.string().trim().optional().or(z.literal('')),
  phone: z.string().trim().min(8, 'phone'),
  email: z.string().trim().email('email'),
  website: z.string().trim().optional().or(z.literal('')),
  country: z.string().trim().min(2, 'min'),
  city: z.string().trim().min(2, 'min'),
  area: z.string().trim().optional().or(z.literal('')),
  address: z.string().trim().min(3, 'min'),
  buildingNumber: z.string().trim().optional().or(z.literal('')),
  mapsUrl: z.string().trim().optional().or(z.literal('')),
  specialties: z.array(z.object({ name: z.string(), department: z.enum(departments) })),
  customSpecialty: z.string().trim().optional().or(z.literal('')),
  customSpecialtyDepartment: z.enum(departments),
  ownerFullName: z.string().trim().optional().or(z.literal('')),
  ownerEmail: z.string().trim().optional().or(z.literal('')),
  ownerPhone: z.string().trim().optional().or(z.literal('')),
  ownerPassword: z.string().optional().or(z.literal('')),
  reuseExistingOwner: z.boolean(),
  workingHours: z.array(z.object({
    day: z.number().int().min(0).max(6),
    enabled: z.boolean(),
    start: z.string(),
    end: z.string(),
  })).length(7),
  plan: z.enum(['monthly', 'yearly']),
  annualFee: z.coerce.number().min(0),
  subscriptionStatus: z.enum(['active', 'trial', 'past_due', 'cancelled']),
  subscriptionStartsAt: z.string().optional().or(z.literal('')),
  subscriptionEndsAt: z.string().optional().or(z.literal('')),
  status: z.enum(['active', 'suspended', 'trial']),
}).superRefine((values, ctx) => {
  if (values.specialties.length === 0 && !values.customSpecialty?.trim()) {
    ctx.addIssue({ code: 'custom', message: 'specialties', path: ['specialties'] })
  }
})

function detailsToValues(details?: PlatformClinicDetails | null): PlatformClinicFormValues {
  const clinic = details?.clinic
  const currentSpecialties = (details?.specialties ?? []).map((item) => ({ name: item.name, department: item.department }))
  return {
    name: clinic?.name ?? '',
    slug: clinic?.slug ?? '',
    type: clinic?.type ?? 'general',
    description: clinic?.description ?? '',
    logo: clinic?.logo ?? '',
    phone: clinic?.phone ?? '',
    email: clinic?.email ?? '',
    website: clinic?.website ?? '',
    country: 'Egypt',
    city: clinic?.city ?? '',
    area: clinic?.area ?? '',
    address: clinic?.address ?? '',
    buildingNumber: clinic?.buildingNumber ?? '',
    mapsUrl: clinic?.mapsUrl ?? '',
    specialties: currentSpecialties,
    customSpecialty: '',
    customSpecialtyDepartment: clinic?.type === 'mental-health' ? 'psychiatry' : 'general',
    ownerFullName: '',
    ownerEmail: '',
    ownerPhone: '',
    ownerPassword: '',
    reuseExistingOwner: false,
    workingHours: clinic?.workingHours?.length === 7 ? clinic.workingHours : defaultClinicWorkingHours(),
    plan: clinic?.plan ?? 'yearly',
    annualFee: clinic?.annualFee ?? planPrices.yearly,
    subscriptionStatus: clinic?.subscriptionStatus ?? 'trial',
    subscriptionStartsAt: clinic?.subscriptionStartsAt ? String(clinic.subscriptionStartsAt).slice(0, 10) : todayIso(),
    subscriptionEndsAt: clinic?.subscriptionEndsAt ? String(clinic.subscriptionEndsAt).slice(0, 10) : '',
    status: clinic?.status ?? 'active',
  }
}

type ClinicFormProps = {
  mode: 'create' | 'edit'
  initial?: PlatformClinicDetails | null
  pending?: boolean
  errorMessage?: string
  onSubmit: (values: PlatformClinicFormValues) => void
  onCancel: () => void
}

export function ClinicForm({ mode, initial, pending = false, errorMessage, onSubmit, onCancel }: ClinicFormProps) {
  const { t } = useTranslation()
  const [slugTouched, setSlugTouched] = useState(mode === 'edit')
  const form = useForm<PlatformClinicFormValues>({
    resolver: zodResolver(schema) as never,
    defaultValues: detailsToValues(initial),
  })
  const specialties = useWatch({ control: form.control, name: 'specialties' })
  const clinicType = useWatch({ control: form.control, name: 'type' })
  const typeDepartments = clinicTypeProfile(clinicType).departments
  const reuseExistingOwner = useWatch({ control: form.control, name: 'reuseExistingOwner' })
  const nameValue = useWatch({ control: form.control, name: 'name' })
  const hours = useWatch({ control: form.control, name: 'workingHours' })

  useEffect(() => {
    const allowed = new Set(clinicTypeProfile(clinicType).departments)
    const current = form.getValues('specialties')
    const next = current.filter((item) => allowed.has(item.department))
    if (next.length !== current.length) form.setValue('specialties', next)
    if (!allowed.has(form.getValues('customSpecialtyDepartment'))) {
      const first = typeDepartments[0]
      if (first) form.setValue('customSpecialtyDepartment', first)
    }
  }, [clinicType, form, typeDepartments])

  useEffect(() => {
    if (mode !== 'create') {
      return
    }
    function clearAutofill() {
      form.setValue('email', '')
      form.setValue('ownerEmail', '')
      form.setValue('ownerPassword', '')
      form.setValue('phone', '')
      form.setValue('ownerPhone', '')
    }
    clearAutofill()
    const first = window.setTimeout(clearAutofill, 50)
    const second = window.setTimeout(clearAutofill, 400)
    return () => {
      window.clearTimeout(first)
      window.clearTimeout(second)
    }
  }, [form, mode])

  useEffect(() => {
    if (!slugTouched && mode === 'create' && nameValue?.trim()) {
      form.setValue('slug', suggestClinicSlug(nameValue), { shouldValidate: true })
    }
  }, [form, mode, nameValue, slugTouched])

  function toggleSpecialty(preset: PlatformSpecialtyInput) {
    const current = form.getValues('specialties')
    if (current.some((item) => item.name === preset.name)) {
      form.setValue('specialties', current.filter((item) => item.name !== preset.name), { shouldValidate: true })
      return
    }
    form.setValue('specialties', [...current, preset], { shouldValidate: true })
  }

  function handleSubmit(values: PlatformClinicFormValues) {
    if (mode === 'create') {
      if (values.reuseExistingOwner) {
        if (!values.ownerEmail.trim()) {
          form.setError('ownerEmail', { message: 'email' })
          return
        }
      } else if (!values.ownerFullName.trim() || !values.ownerEmail.trim() || !values.ownerPhone.trim() || values.ownerPassword.length < 8) {
        if (!values.ownerFullName.trim()) form.setError('ownerFullName', { message: 'min' })
        if (!values.ownerEmail.trim()) form.setError('ownerEmail', { message: 'email' })
        if (!values.ownerPhone.trim()) form.setError('ownerPhone', { message: 'phone' })
        if (values.ownerPassword.length < 8) form.setError('ownerPassword', { message: 'password' })
        return
      }
    }
    onSubmit(values)
  }

  return (
    <form className="space-y-6" autoComplete="off" onSubmit={form.handleSubmit(handleSubmit)} noValidate>
      <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
        <input type="text" name="username" autoComplete="username" tabIndex={-1} />
        <input type="password" name="password" autoComplete="current-password" tabIndex={-1} />
      </div>
      <section className={cn(cardClass, 'space-y-4 p-5')}>
        <h2 className="text-base font-semibold">{t('admin.sectionClinic')}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Select
              label={t('clinicTypes.label')}
              options={clinicTypes.map((value) => ({ value, label: t(`clinicTypes.${value}`) }))}
              disabled={mode === 'edit'}
              {...form.register('type')}
            />
            <p className="mt-1 text-xs text-slate-500">{t('clinicTypes.hint')}</p>
          </div>
          <Input label={t('admin.clinicName')} autoComplete="organization" error={fieldError(t, form.formState.errors.name?.message)} {...form.register('name')} />
          <div>
            <Input
              label={t('admin.clinicSlug')}
              autoComplete="off"
              error={fieldError(t, form.formState.errors.slug?.message)}
              {...form.register('slug', { onChange: () => setSlugTouched(true) })}
            />
            <p className="mt-1 text-xs text-slate-500">{t('admin.slugHint')}</p>
          </div>
          <Input label={t('common.phone')} autoComplete="off" error={fieldError(t, form.formState.errors.phone?.message)} {...form.register('phone')} />
          <Input label={t('common.email')} type="email" autoComplete="off" error={fieldError(t, form.formState.errors.email?.message)} {...form.register('email')} />
          <Input label={t('admin.website')} autoComplete="off" {...form.register('website')} />
          <Input label={t('admin.logoUrl')} autoComplete="off" {...form.register('logo')} />
        </div>
        <Textarea label={t('common.description')} {...form.register('description')} />
      </section>

      <section className={cn(cardClass, 'space-y-4 p-5')}>
        <h2 className="text-base font-semibold">{t('admin.sectionAddress')}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label={t('common.country')}
            options={[{ value: 'Egypt', label: t('countries.egypt') }]}
            {...form.register('country')}
          />
          <Input label={t('common.city')} error={fieldError(t, form.formState.errors.city?.message)} {...form.register('city')} />
          <Input label={t('admin.area')} {...form.register('area')} />
          <Input label={t('admin.buildingNumber')} {...form.register('buildingNumber')} />
          <div className="md:col-span-2">
            <Input label={t('common.address')} error={fieldError(t, form.formState.errors.address?.message)} {...form.register('address')} />
          </div>
          <div className="md:col-span-2">
            <Input label={t('admin.mapsUrl')} {...form.register('mapsUrl')} />
          </div>
        </div>
      </section>

      <section className={cn(cardClass, 'space-y-4 p-5')}>
        <h2 className="text-base font-semibold">{t('admin.sectionSpecialties')}</h2>
        {typeDepartments.map((department) => {
          const presets = SPECIALTY_PRESETS.filter((item) => item.department === department)
          const custom = specialties.filter((item) => item.department === department && !presets.some((preset) => preset.name === item.name))
          return (
            <div key={department} className="space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{t(`departments.${department}`)}</p>
              <div className="flex flex-wrap gap-2">
                {[...presets, ...custom].map((preset) => {
                  const selected = specialties.some((item) => item.name === preset.name)
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      aria-pressed={selected}
                      className={cn(
                        'rounded-xl border px-3 py-1.5 text-sm',
                        selected
                          ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-950 dark:text-teal-100'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200',
                      )}
                      onClick={() => toggleSpecialty(preset)}
                    >
                      {preset.name}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
        <div className="grid gap-4 md:grid-cols-2">
          <Input label={t('admin.customSpecialty')} {...form.register('customSpecialty')} />
          {typeDepartments.length > 1 ? (
            <Select label={t('departments.label')} options={typeDepartments.map((value) => ({ value, label: t(`departments.${value}`) }))} {...form.register('customSpecialtyDepartment')} />
          ) : null}
        </div>
        {form.formState.errors.specialties ? (
          <p className="text-sm text-rose-600">{fieldError(t, form.formState.errors.specialties.message)}</p>
        ) : null}
      </section>

      {mode === 'create' ? (
        <section className={cn(cardClass, 'space-y-4 p-5')}>
          <h2 className="text-base font-semibold">{t('admin.sectionOwner')}</h2>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...form.register('reuseExistingOwner')} />
            {t('admin.reuseExistingOwner')}
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            {!reuseExistingOwner ? (
              <Input label={t('admin.ownerName')} autoComplete="off" error={fieldError(t, form.formState.errors.ownerFullName?.message)} {...form.register('ownerFullName')} />
            ) : null}
            <Input label={t('admin.ownerEmail')} type="email" autoComplete="off" error={fieldError(t, form.formState.errors.ownerEmail?.message)} {...form.register('ownerEmail')} />
            {!reuseExistingOwner ? (
              <>
                <Input label={t('admin.ownerPhone')} autoComplete="off" error={fieldError(t, form.formState.errors.ownerPhone?.message)} {...form.register('ownerPhone')} />
                <Input
                  label={t('admin.ownerPassword')}
                  type="password"
                  autoComplete="new-password"
                  readOnly
                  error={fieldError(t, form.formState.errors.ownerPassword?.message)}
                  {...form.register('ownerPassword')}
                  onFocus={(event) => {
                    event.currentTarget.readOnly = false
                  }}
                />
              </>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className={cn(cardClass, 'space-y-4 p-5')}>
        <h2 className="text-base font-semibold">{t('admin.sectionHours')}</h2>
        <WorkingHoursEditor value={hours} onChange={(value) => form.setValue('workingHours', value)} />
      </section>

      <section className={cn(cardClass, 'space-y-4 p-5')}>
        <h2 className="text-base font-semibold">{t('admin.sectionSubscription')}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label={t('common.plan')}
            options={clinicPlans.map((plan) => ({ value: plan, label: t(`plans.${plan}`) }))}
            {...form.register('plan', {
              // Moving between cycles brings the list price along, unless the fee was set by hand.
              onChange: (event: { target: { value: ClinicPlan } }) => {
                const fee = Number(form.getValues('annualFee'))
                if (!fee || Object.values(planPrices).includes(fee)) form.setValue('annualFee', planPrices[event.target.value])
              },
            })}
          />
          <Select
            label={t('admin.subscriptionStatus')}
            options={[
              { value: 'active', label: t('status.active') },
              { value: 'trial', label: t('status.trial') },
              { value: 'past_due', label: t('status.past_due') },
              { value: 'cancelled', label: t('status.cancelled') },
            ]}
            {...form.register('subscriptionStatus')}
          />
          <Input label={t('admin.fee')} type="number" min={0} {...form.register('annualFee')} />
          <Select
            label={t('admin.clinicStatus')}
            options={[
              { value: 'active', label: t('status.active') },
              { value: 'suspended', label: t('status.suspended') },
              { value: 'trial', label: t('status.trial') },
            ]}
            {...form.register('status')}
          />
          <Input label={t('admin.subscriptionStart')} type="date" {...form.register('subscriptionStartsAt')} />
          <Input label={t('admin.subscriptionEnd')} type="date" {...form.register('subscriptionEndsAt')} />
        </div>
      </section>

      {errorMessage ? <p className="text-sm text-rose-600">{errorMessage}</p> : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={pending}>{mode === 'create' ? t('admin.createClinic') : t('common.save')}</Button>
      </div>
    </form>
  )
}
