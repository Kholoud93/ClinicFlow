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
import { buttonClassName, cardClass } from '../../../components/ui/styles.ts'
import { ImagePlus, KeyRound, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  defaultClinicWorkingHours,
  suggestClinicSlug,
} from '../../../services/platform-api.ts'
import { GOVERNORATES, cycleEnd, discountedPrices, generatePassword, logoDataUrl } from '../admin-data.ts'
import { SpecialtyPicker } from './SpecialtyPicker.tsx'
import { clinicTypeProfile, clinicTypes } from '../../../types/clinic-type.ts'
import { departments } from '../../../types/department.types.ts'
import { discountModes, type ClinicStructure, type PlatformClinicDetails, type PlatformClinicFormValues } from '../../../types/platform.types.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'
import { clinicPlans, planPrices } from '../../../utils/plans.ts'
import type { ClinicPlan } from '../../../types/clinic.types.ts'
import { formatMoney, todayIso } from '../../../utils/formatDate.ts'

const schema = z.object({
  name: z.string().trim().min(2, 'min'),
  slug: z.string().trim().min(2, 'slug').regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug'),
  type: z.enum(clinicTypes),
  structure: z.enum(['clinic', 'complex']),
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
  discount: z.object({
    mode: z.enum(discountModes),
    percent: z.coerce.number().min(0).max(100),
    firstPrice: z.coerce.number().min(0),
  }),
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
    structure: clinic?.structure ?? 'clinic',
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
    discount: details?.discount ?? { mode: 'none', percent: 0, firstPrice: 0 },
    subscriptionStatus: clinic?.subscriptionStatus ?? 'trial',
    subscriptionStartsAt: clinic?.subscriptionStartsAt ? String(clinic.subscriptionStartsAt).slice(0, 10) : todayIso(),
    subscriptionEndsAt: clinic?.subscriptionEndsAt ? String(clinic.subscriptionEndsAt).slice(0, 10) : cycleEnd(todayIso(), clinic?.plan ?? 'yearly'),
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
  const { t, i18n } = useTranslation()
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
  const slugValue = useWatch({ control: form.control, name: 'slug' })
  const structure = useWatch({ control: form.control, name: 'structure' })
  const city = useWatch({ control: form.control, name: 'city' })
  const customSpecialty = useWatch({ control: form.control, name: 'customSpecialty' })
  const customDepartment = useWatch({ control: form.control, name: 'customSpecialtyDepartment' })
  const discount = useWatch({ control: form.control, name: 'discount' })
  const feeValue = useWatch({ control: form.control, name: 'annualFee' })
  const planValue = useWatch({ control: form.control, name: 'plan' })
  const [endTouched, setEndTouched] = useState(mode === 'edit')
  const [logoPreview, setLogoPreview] = useState(initial?.clinic.logo ?? '')
  const [logoUpload, setLogoUpload] = useState<string | null | undefined>(undefined)
  const [generated, setGenerated] = useState('')
  const cityOptions = GOVERNORATES.map((item) => ({ value: item.ar, label: i18n.language === 'ar' ? item.ar : item.en }))
  if (city && !GOVERNORATES.some((item) => item.ar === city)) cityOptions.unshift({ value: city, label: city })

  /** Keeps the end date one cycle after the start until it is set by hand. */
  function syncEnd() {
    if (endTouched) return
    const end = cycleEnd(form.getValues('subscriptionStartsAt') || todayIso(), form.getValues('plan'))
    if (end) form.setValue('subscriptionEndsAt', end)
  }

  async function pickLogo(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error(t('admin.logoNotImage'))
      return
    }
    try {
      const dataUrl = await logoDataUrl(file)
      setLogoPreview(dataUrl)
      setLogoUpload(dataUrl)
    } catch {
      toast.error(t('admin.logoNotImage'))
    }
  }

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
    onSubmit({ ...values, logoUpload })
  }

  return (
    <form className="space-y-6" autoComplete="off" onSubmit={form.handleSubmit(handleSubmit)} noValidate>
      <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
        <input type="text" name="username" autoComplete="username" tabIndex={-1} />
        <input type="password" name="password" autoComplete="current-password" tabIndex={-1} />
      </div>
      <section className={cn(cardClass, 'space-y-4 p-5')}>
        <h2 className="text-base font-semibold">{t('admin.sectionClinic')}</h2>
        <div role="radiogroup" aria-label={t('admin.structure')} className="grid gap-2 sm:grid-cols-2">
          {(['clinic', 'complex'] as ClinicStructure[]).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={structure === value}
              onClick={() => form.setValue('structure', value)}
              className={cn(
                'rounded-xl border p-3 text-start transition',
                structure === value
                  ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-100 dark:border-teal-400 dark:bg-teal-950 dark:ring-teal-900'
                  : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800',
              )}
            >
              <span className="block text-sm font-semibold">{t(`admin.structures.${value}`)}</span>
              <span className="mt-0.5 block text-xs text-slate-500">{t(`admin.structureHints.${value}`)}</span>
            </button>
          ))}
        </div>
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
          <Input label={t('admin.clinicName')} autoComplete="organization" error={fieldError(t, form.formState.errors.name?.message)} required {...form.register('name')} />
          <div>
            <Input
              label={t('admin.clinicSlug')}
              autoComplete="off"
              error={fieldError(t, form.formState.errors.slug?.message)}
              required {...form.register('slug', { onChange: () => setSlugTouched(true) })}
            />
            <p className="mt-1 text-xs text-slate-500">{t('admin.slugHint')}</p>
            {slugValue ? (
              <p className="mt-1 text-xs text-teal-700 dark:text-teal-300" dir="ltr">{`${window.location.host}/book/${slugValue}`}</p>
            ) : null}
          </div>
          <Input label={t('common.phone')} autoComplete="off" error={fieldError(t, form.formState.errors.phone?.message)} required {...form.register('phone')} />
          <Input label={t('common.email')} type="email" autoComplete="off" error={fieldError(t, form.formState.errors.email?.message)} required {...form.register('email')} />
          <Input label={t('admin.website')} autoComplete="off" {...form.register('website')} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
            {logoPreview ? <img src={logoPreview} alt="" className="h-full w-full object-contain" /> : <ImagePlus className="h-6 w-6 text-slate-400" aria-hidden />}
          </div>
          <label className={cn(buttonClassName('secondary'), 'cursor-pointer')}>
            <ImagePlus className="h-4 w-4" aria-hidden />
            {logoPreview ? t('admin.changeLogo') : t('admin.uploadLogo')}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => {
                void pickLogo(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </label>
          {logoPreview ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setLogoPreview('')
                setLogoUpload(initial?.clinic.logo ? null : undefined)
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              {t('admin.removeLogo')}
            </Button>
          ) : null}
          <p className="w-full text-xs text-slate-500">{t('admin.logoHint')}</p>
        </div>
        <Textarea label={t('common.description')} {...form.register('description')} />
      </section>

      <section className={cn(cardClass, 'space-y-4 p-5')}>
        <h2 className="text-base font-semibold">{t('admin.sectionAddress')}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label={t('common.country')}
            options={[{ value: 'Egypt', label: t('countries.egypt') }]}
            required {...form.register('country')}
          />
          <Select
            label={t('admin.governorate')}
            options={[{ value: '', label: t('admin.pickGovernorate') }, ...cityOptions]}
            error={fieldError(t, form.formState.errors.city?.message)}
            required {...form.register('city')}
          />
          <Input label={t('admin.area')} {...form.register('area')} />
          <Input label={t('admin.buildingNumber')} {...form.register('buildingNumber')} />
          <div className="md:col-span-2">
            <Input label={t('common.address')} error={fieldError(t, form.formState.errors.address?.message)} required {...form.register('address')} />
          </div>
          <div className="md:col-span-2">
            <Input label={t('admin.mapsUrl')} {...form.register('mapsUrl')} />
          </div>
        </div>
      </section>

      <section className={cn(cardClass, 'space-y-4 p-5')}>
        <h2 className="text-base font-semibold">{t('admin.sectionSpecialties')}</h2>
        <p className="text-sm text-slate-500">{t(`admin.specialtiesHint.${structure}`)}</p>
        <SpecialtyPicker
          departments={typeDepartments}
          value={specialties}
          onChange={(next) => form.setValue('specialties', next, { shouldValidate: true })}
          custom={customSpecialty ?? ''}
          onCustomChange={(next) => form.setValue('customSpecialty', next)}
          customDepartment={customDepartment}
          onCustomDepartmentChange={(next) => form.setValue('customSpecialtyDepartment', next)}
          error={form.formState.errors.specialties ? fieldError(t, form.formState.errors.specialties.message) : undefined}
        />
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
                <div className="flex flex-wrap items-center gap-3 md:col-start-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const password = generatePassword()
                      form.setValue('ownerPassword', password, { shouldValidate: true })
                      setGenerated(password)
                    }}
                  >
                    <KeyRound className="h-4 w-4" aria-hidden />
                    {t('admin.generatePassword')}
                  </Button>
                  {generated ? (
                    <span className="text-sm text-slate-600 dark:text-slate-300">
                      {t('admin.generatedPassword')} <code dir="ltr" className="rounded bg-slate-100 px-1.5 py-0.5 font-num dark:bg-slate-800">{generated}</code>
                    </span>
                  ) : null}
                </div>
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
                syncEnd()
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
          <div className="space-y-3 rounded-xl border border-slate-200 p-4 md:col-span-2 dark:border-slate-700">
            <div className="grid gap-3 md:grid-cols-2">
              <Select
                label={t('admin.discount.label')}
                options={discountModes.map((mode) => ({ value: mode, label: t(`admin.discount.mode.${mode}`) }))}
                {...form.register('discount.mode')}
              />
              {discount?.mode === 'first-percent' || discount?.mode === 'every-percent' ? (
                <Input label={t('admin.discount.percent')} type="number" min={0} max={100} step="any" {...form.register('discount.percent')} />
              ) : null}
              {discount?.mode === 'first-price' ? (
                <Input label={t(`admin.discount.firstPrice.${planValue === 'monthly' ? 'monthly' : 'yearly'}`)} type="number" min={0} {...form.register('discount.firstPrice')} />
              ) : null}
            </div>
            {discount && discount.mode !== 'none' ? (() => {
              const prices = discountedPrices(Number(feeValue) || 0, discount)
              return (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {t(`admin.discount.preview.${planValue === 'monthly' ? 'monthly' : 'yearly'}`, {
                    first: formatMoney(prices.first, i18n.language),
                    later: formatMoney(prices.later, i18n.language),
                  })}
                </p>
              )
            })() : null}
          </div>
          <Select
            label={t('admin.clinicStatus')}
            options={[
              { value: 'active', label: t('status.active') },
              { value: 'suspended', label: t('status.suspended') },
              { value: 'trial', label: t('status.trial') },
            ]}
            {...form.register('status')}
          />
          <Input label={t('admin.subscriptionStart')} type="date" {...form.register('subscriptionStartsAt', { onChange: syncEnd })} />
          <div>
            <Input label={t('admin.subscriptionEnd')} type="date" {...form.register('subscriptionEndsAt', { onChange: () => setEndTouched(true) })} />
            {!endTouched ? <p className="mt-1 text-xs text-slate-500">{t('admin.endAuto')}</p> : null}
          </div>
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
