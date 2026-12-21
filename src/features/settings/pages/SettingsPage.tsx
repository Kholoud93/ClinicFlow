import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { WorkingHoursEditor } from '../../../components/shared/WorkingHoursEditor.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCurrentClinic, useSaveClinicHours, useSaveClinicProfile } from '../../../hooks/use-clinic.ts'
import type { ClinicProfileValues } from '../../../types/clinic.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'
import { DataExportSettings } from '../components/DataExportSettings.tsx'
import { ProfileSettings } from '../components/ProfileSettings.tsx'
import { ReminderSettings } from '../components/ReminderSettings.tsx'
import { QueueScreenSettings } from '../components/QueueScreenSettings.tsx'
import { SpecialtyToolsSettings } from '../components/SpecialtyToolsSettings.tsx'
import { ThemeSettings } from '../components/ThemeSettings.tsx'
import { TwoFactorSettings } from '../components/TwoFactorSettings.tsx'

const schema = z.object({
  name: z.string().trim().min(2, 'min'),
  nameAr: z.string().trim(),
  phone: z.string().trim().min(8, 'phone'),
  email: z.string().trim().email('email'),
  address: z.string().trim().min(2, 'min'),
  city: z.string().trim().min(2, 'min'),
  country: z.string().trim().min(2, 'min'),
  timezone: z.string().trim().min(2, 'required'),
  description: z.string(),
})

export function SettingsPage() {
  const { t } = useTranslation()
  const clinic = useCurrentClinic()
  const saveProfile = useSaveClinicProfile()
  const saveHours = useSaveClinicHours()
  const current = clinic.data
  const canManageClinic = Boolean(current?.myPermissions?.includes('settings.edit'))
  const form = useForm<ClinicProfileValues>({
    resolver: zodResolver(schema),
    values: current
      ? {
          name: current.name,
          nameAr: current.nameAr ?? '',
          phone: current.phone,
          email: current.email,
          address: current.address,
          city: current.city,
          country: current.country,
          timezone: current.timezone,
          description: contentText(t, current.descriptionKey, current.description),
        }
      : undefined,
  })

  return (
    <QueryState isLoading={clinic.isLoading} isError={clinic.isError} onRetry={() => void clinic.refetch()}>
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <div className="grid gap-6 xl:grid-cols-2">
        {canManageClinic && current ? (
          <>
            <section className={cn(cardClass, 'p-5')}>
              <h2 className="text-base font-semibold">{t('settings.clinic')}</h2>
              {current?.type === 'mental-health' ? (
                <p className="mt-2 text-sm text-slate-500">{t('settings.clinicType')}: {t(`clinicTypes.${current.type}`)}</p>
              ) : null}
              {current ? (
                <form
                  className="mt-4 grid gap-4 sm:grid-cols-2"
                  onSubmit={form.handleSubmit((values) => saveProfile.mutate(values, { onSuccess: () => toast.success(t('settings.clinicSaved')) }))}
                  noValidate
                >
                  <div className="sm:col-span-2"><Input label={t('settings.name')} error={fieldError(t, form.formState.errors.name?.message)} required {...form.register('name')} /></div>
                  <div className="sm:col-span-2"><Input label={t('settings.nameAr')} dir="rtl" {...form.register('nameAr')} /></div>
                  <Input label={t('common.phone')} error={fieldError(t, form.formState.errors.phone?.message)} required {...form.register('phone')} />
                  <Input label={t('common.email')} error={fieldError(t, form.formState.errors.email?.message)} required {...form.register('email')} />
                  <Input label={t('common.city')} required {...form.register('city')} />
                  <Select
                    label={t('common.country')}
                    options={[{ value: 'Egypt', label: t('countries.egypt') }]}
                    required {...form.register('country')}
                  />
                  <div className="sm:col-span-2"><Input label={t('common.address')} required {...form.register('address')} /></div>
                  <div className="sm:col-span-2">
                    <Select
                      label={t('settings.timezone')}
                      options={[{ value: 'Africa/Cairo', label: t('timezones.cairo') }]}
                      required {...form.register('timezone')}
                    />
                  </div>
                  <div className="sm:col-span-2"><Textarea label={t('common.description')} {...form.register('description')} /></div>
                  <div className="sm:col-span-2"><Button type="submit" disabled={saveProfile.isPending}>{t('common.save')}</Button></div>
                </form>
              ) : null}
            </section>
            <section className={cn(cardClass, 'p-5')}>
              <h2 className="text-base font-semibold">{t('settings.hours')}</h2>
              <p className="mt-1 mb-4 text-sm text-slate-500">{t('settings.hoursHint')}</p>
              {current ? (
                <HoursForm
                  key={current.workingHours.map((item) => `${item.day}${item.start}${item.enabled}`).join()}
                  initial={current.workingHours}
                  pending={saveHours.isPending}
                  onSave={(hours, toDoctors) => saveHours.mutate({ hours, toDoctors }, { onSuccess: () => toast.success(t('settings.hoursSaved')) })}
                />
              ) : null}
            </section>
          </>
        ) : null}
        {canManageClinic && current ? (
          <ReminderSettings key={`${current.reminders.enabled}-${current.reminders.hoursBefore}-${current.reminders.cancellationEmail}`} initial={current.reminders} />
        ) : null}
        {canManageClinic && current ? <QueueScreenSettings enabled={current.queueDisplay} /> : null}
        {canManageClinic && current ? <SpecialtyToolsSettings key={current.specialtyTools.join()} initial={current.specialtyTools} /> : null}
        {current?.myRole === 'owner' || current?.myRole === 'admin' ? <DataExportSettings /> : null}
        <ProfileSettings />
        <TwoFactorSettings />
        <ThemeSettings />
      </div>
    </QueryState>
  )
}

function HoursForm({
  initial,
  pending,
  onSave,
}: {
  initial: NonNullable<ReturnType<typeof useCurrentClinic>['data']>['workingHours']
  pending: boolean
  onSave: (hours: NonNullable<ReturnType<typeof useCurrentClinic>['data']>['workingHours'], toDoctors: boolean) => void
}) {
  const { t } = useTranslation()
  const form = useForm({ defaultValues: { workingHours: initial, toDoctors: true } })
  const hours = useWatch({ control: form.control, name: 'workingHours' })

  return (
    <form onSubmit={form.handleSubmit((values) => onSave(hours, values.toDoctors))}>
      <WorkingHoursEditor value={hours} onChange={(value) => form.setValue('workingHours', value)} />
      <label className="mt-4 flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100">
        <input type="checkbox" {...form.register('toDoctors')} />
        {t('settings.hoursToDoctors')}
      </label>
      <Button className="mt-4" type="submit" disabled={pending}>{t('common.save')}</Button>
    </form>
  )
}
