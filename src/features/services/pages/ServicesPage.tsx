import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { isTest } from '../../../utils/service-kind.ts'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { DepartmentBadge } from '../../../components/shared/DepartmentBadge.tsx'
import { DepartmentFilter, type DepartmentFilterValue } from '../../../components/shared/DepartmentFilter.tsx'
import { useCan, useHasDepartments } from '../../../hooks/use-clinic.ts'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { useAestheticClinic, useSpecialtyTool } from '../../../hooks/use-specialty-tools.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useSaveService, useServices, useSpecialties } from '../../../hooks/use-clinic.ts'
import { appointmentModes } from '../../../types/appointment.types.ts'
import type { ClinicService, ServiceDoctorShare, ServiceFormValues } from '../../../types/catalog.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'
import { formatMoney } from '../../../utils/formatDate.ts'
import { matchesSearch } from '../../../utils/search-text.ts'

// A laser / aesthetic clinic's sessions have no set length: left empty, the visit takes this long on the calendar.
const DEFAULT_MINUTES = 30

const schema = (flexibleLength: boolean) => z.object({
  specialtyId: z.string().min(1, 'required'),
  name: z.string().trim().min(2, 'min'),
  durationMinutes: flexibleLength ? z.number().min(10, 'required').or(z.nan()) : z.number({ error: 'required' }).min(10, 'required'),
  price: z.number({ error: 'required' }).min(0, 'required'),
  mode: z.enum(appointmentModes),
  currency: z.enum(['EGP', 'USD']),
  visitType: z.enum(['', 'first', 'follow-up', 'session', 'test']),
  surgery: z.boolean(),
  onSite: z.boolean(),
  pricePerPulse: z.number().min(0, 'required'),
  active: z.boolean(),
  sharePercent: z.number().min(0, 'percent').max(100, 'percent').or(z.nan()),
  shareDeduct: z.number().min(0, 'required').or(z.nan()),
  shareDeductType: z.enum(['fixed', 'percent', 'per-pulse']),
}).superRefine((value, ctx) => {
  // A flat-price service needs its price; one charged by the pulse may have none.
  if (!(value.pricePerPulse > 0) && !(value.price >= 1)) ctx.addIssue({ code: 'custom', message: 'required', path: ['price'] })
  if (value.shareDeductType === 'percent' && value.shareDeduct > 100) ctx.addIssue({ code: 'custom', message: 'percent', path: ['shareDeduct'] })
})

type FormValues = ServiceFormValues & { sharePercent: number; shareDeduct: number; shareDeductType: ServiceDoctorShare['deductType'] }

function ServiceForm({ service, onDone }: { service?: ClinicService; onDone: () => void }) {
  const { t } = useTranslation()
  const hasDepartments = useHasDepartments()
  const specialties = useSpecialties()
  const liveSpecialties = (specialties.data ?? []).filter((item) => !item.deleted)
  const save = useSaveService()
  // Aesthetic clinics (the laser tool on) price by the session and set no length.
  const aesthetic = useAestheticClinic()
  // The clinicians' share is set by those who handle the clinic's money.
  // Only aesthetic clinics pay their doctors per service; a service that already has a share keeps the field.
  const canSetShare = useCan('finance.edit') && (aesthetic || service?.doctorShare?.percent != null)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema(aesthetic)),
    defaultValues: {
      specialtyId: service?.specialtyId ?? liveSpecialties[0]?.id ?? '',
      name: service ? contentText(t, service.nameKey, service.name) : '',
      // A new service starts empty: the clinic types its own length and price.
      durationMinutes: service?.durationMinutes ?? (undefined as unknown as number),
      price: service?.price ?? (undefined as unknown as number),
      mode: service?.mode ?? 'in-person',
      currency: service?.currency ?? 'EGP',
      visitType: service?.visitType ?? '',
      surgery: service?.surgery ?? false,
      pricePerPulse: service?.pricePerPulse ?? 0,
      active: service?.active ?? true,
      onSite: service?.onSite ?? true,
      sharePercent: service?.doctorShare?.percent ?? Number.NaN,
      shareDeduct: service?.doctorShare?.deduct || Number.NaN,
      shareDeductType: service?.doctorShare?.deductType ?? 'fixed',
    },
  })
  const sharePercent = useWatch({ control: form.control, name: 'sharePercent' })
  const shareSet = !Number.isNaN(sharePercent)
  const deductType = useWatch({ control: form.control, name: 'shareDeductType' })

  function submit({ sharePercent, shareDeduct, shareDeductType, ...values }: FormValues) {
    const doctorShare: ServiceDoctorShare | undefined = canSetShare
      ? Number.isNaN(sharePercent)
        ? { percent: null, deduct: 0, deductType: 'fixed' }
        : { percent: sharePercent, deduct: Number.isNaN(shareDeduct) ? 0 : shareDeduct, deductType: shareDeductType }
      : undefined
    save.mutate(
      { values: { ...values, durationMinutes: Number.isNaN(values.durationMinutes) ? DEFAULT_MINUTES : values.durationMinutes, doctorShare }, id: service?.id },
      { onSuccess: () => { toast.success(t('services.saved')); onDone() } },
    )
  }
  const byPulse = useWatch({ control: form.control, name: 'pricePerPulse' }) > 0
  // Pulse pricing is for laser clinics and the operation flag for surgical ones;
  // a service that already has either keeps the field so it can be changed.
  const showPulse = aesthetic || (service?.pricePerPulse ?? 0) > 0
  const showSurgery = useSpecialtyTool('surgery') || Boolean(service?.surgery)

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(submit)} noValidate>
      <div className="sm:col-span-2">
        <Select label={t('common.specialty')} options={liveSpecialties.map((item) => ({ value: item.id, label: hasDepartments ? `${contentText(t, item.nameKey, item.name)} · ${t(`departments.${item.department}`)}` : contentText(t, item.nameKey, item.name) }))} required {...form.register('specialtyId')} />
      </div>
      <div className="sm:col-span-2">
        <Select
          label={t('services.mode')}
          options={appointmentModes.map((item) => ({ value: item, label: t(`appointments.modes.${item}`) }))}
          {...form.register('mode')}
        />
      </div>
      <div className="sm:col-span-2">
        <Input label={t('services.name')} error={fieldError(t, form.formState.errors.name?.message)} required {...form.register('name')} />
      </div>
      <Input label={t('common.duration')} type="number" min={10} error={fieldError(t, form.formState.errors.durationMinutes?.message)} required={!aesthetic} {...form.register('durationMinutes', { valueAsNumber: true })} />
      <Input label={byPulse ? t('services.sessionFee') : aesthetic ? t('services.sessionPrice') : t('common.price')} type="number" min={0} error={fieldError(t, form.formState.errors.price?.message)} required {...form.register('price', { valueAsNumber: true })} />
      <div className="sm:col-span-2">
        <Select
          label={t('services.currency')}
          options={(['EGP', 'USD'] as const).map((item) => ({ value: item, label: t(`services.currencies.${item}`) }))}
          {...form.register('currency')}
        />
      </div>
      <div className="sm:col-span-2">
        <Select
          label={t('visitTypes.serviceLabel')}
          options={[
            { value: '', label: t('visitTypes.types.follow-up') },
            { value: 'session', label: t('visitTypes.types.session') },
            { value: 'first', label: t('visitTypes.types.first') },
            { value: 'test', label: t('visitTypes.types.test') },
          ]}
          {...form.register('visitType')}
        />
      </div>
      {showPulse ? (
        <div className="sm:col-span-2">
          <Input label={t('services.pricePerPulse')} type="number" min={0} step="0.01" error={fieldError(t, form.formState.errors.pricePerPulse?.message)} {...form.register('pricePerPulse', { valueAsNumber: true })} />
        </div>
      ) : null}
      {canSetShare ? (
        <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-3 dark:border-slate-700">
          <legend className="px-1 text-sm font-semibold">{t('services.doctorShare.title')}</legend>
          <Input label={t('services.doctorShare.percent')} type="number" min={0} max={100} step="0.01" error={fieldError(t, form.formState.errors.sharePercent?.message)} {...form.register('sharePercent', { valueAsNumber: true })} />
          <>
              <Select
                label={t('services.doctorShare.deductType')}
                value={deductType}
                options={(['fixed', 'percent', ...(showPulse ? ['per-pulse' as const] : [])] as const).map((item) => ({ value: item, label: t(`services.doctorShare.types.${item}`) }))}
                {...form.register('shareDeductType')}
              />
              <Input label={deductType === 'per-pulse' ? t('services.doctorShare.deductPiasters') : t('services.doctorShare.deduct')} type="number" min={0} step="0.01" error={fieldError(t, form.formState.errors.shareDeduct?.message)} {...form.register('shareDeduct', { valueAsNumber: true })} />
          </>
          {!shareSet || sharePercent === 0 ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 sm:col-span-3 dark:bg-amber-950/40 dark:text-amber-200">{t('services.doctorShare.noShare')}</p>
          ) : null}
        </fieldset>
      ) : null}
      {showSurgery ? (
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="mt-1" {...form.register('surgery')} />
          <span>{t('services.surgery')}</span>
        </label>
      ) : null}
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" {...form.register('active')} />
        {t('common.active')}
      </label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" {...form.register('onSite')} />
        {t('services.onSite')}
      </label>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

export function ServicesPage() {
  const { t, i18n } = useTranslation()
  const services = useServices()
  const specialties = useSpecialties()
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState<DepartmentFilterValue>('all')
  const hasDepartments = useHasDepartments()
  const [editing, setEditing] = useState<ClinicService | null>(null)
  const [creating, setCreating] = useState(false)
  const remove = useRecordDelete(undefined, t('services.deactivatedInstead'))
  const servicePrice = (item: ClinicService) => item.pricePerPulse > 0
    ? t('services.perPulse', { price: formatMoney(item.pricePerPulse, i18n.language, item.currency) })
    : formatMoney(item.price, i18n.language, item.currency)
  const live = (services.data ?? []).filter((item) => !item.deleted)
  // Tests are listed on their own, apart from the visits and sessions.
  const searched = live.filter((item) => matchesSearch(contentText(t, item.nameKey, item.name), search))
  const tests = searched.filter((item) => isTest(item))
  const filtered = searched.filter((item) => !isTest(item) && (department === 'all' || item.department === department))
  const table = (items: ClinicService[]) => (
    <>
      <DataTable>
        <THead>
          <tr>
            <Th>{t('common.name')}</Th>
            {hasDepartments ? <Th>{t('departments.label')}</Th> : null}
            <Th>{t('common.specialty')}</Th>
            <Th>{t('services.mode')}</Th>
            <Th>{t('common.duration')}</Th>
            <Th>{t('common.price')}</Th>
            <Th>{t('common.status')}</Th>
            <Th>{t('common.actions')}</Th>
          </tr>
        </THead>
        <tbody>
          {items.map((item) => {
            const specialty = specialties.data?.find((entry) => entry.id === item.specialtyId)
            return (
              <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                <Td className="font-medium">{contentText(t, item.nameKey, item.name)}{item.surgery ? <span className="ms-2 inline-flex rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-200">{t('services.surgery')}</span> : null}{item.onSite === false ? <span className="ms-2 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t('services.offSite')}</span> : null}</Td>
                {hasDepartments ? <Td><DepartmentBadge department={item.department} /></Td> : null}
                <Td>{specialty ? contentText(t, specialty.nameKey, specialty.name) : ''}</Td>
                <Td>{t(`appointments.modes.${item.mode}`)}</Td>
                <Td>{t('common.minutes', { count: item.durationMinutes })}</Td>
                <Td>{servicePrice(item)}</Td>
                <Td><StatusBadge status={item.active ? 'active' : 'inactive'} /></Td>
                <Td><RecordActions onEdit={() => setEditing(item)} onDelete={() => remove(`/services/${item.id}`)} /></Td>
              </tr>
            )
          })}
        </tbody>
      </DataTable>
      <MobileCards>
        {items.map((item) => (
          <RecordCard key={item.id} title={contentText(t, item.nameKey, item.name)} meta={<div className="flex flex-wrap items-center gap-2">{hasDepartments ? <DepartmentBadge department={item.department} /> : null}<span>{t(`appointments.modes.${item.mode}`)}</span><span>{servicePrice(item)}</span></div>} action={<RecordActions onEdit={() => setEditing(item)} onDelete={() => remove(`/services/${item.id}`)} />} />
        ))}
      </MobileCards>
    </>
  )

  return (
    <QueryState isLoading={services.isLoading || specialties.isLoading} isError={services.isError} onRetry={() => void services.refetch()}>
      <PageHeader title={t('services.title')} description={t('services.description')} actions={<Button onClick={() => setCreating(true)}>{t('services.add')}</Button>} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-md"><SearchInput label={t('services.search')} value={search} onChange={setSearch} /></div>
        <DepartmentFilter value={department} onChange={setDepartment} />
      </div>
      {filtered.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('services.empty')} /> : table(filtered)}
      {tests.length > 0 ? (
        <section className="mt-8 space-y-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">{t('departments.tests')}</h2>
          {table(tests)}
        </section>
      ) : null}
      <Modal open={creating || Boolean(editing)} title={editing ? t('services.edit') : t('services.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? <ServiceForm key={editing?.id ?? 'new'} service={editing ?? undefined} onDone={() => { setCreating(false); setEditing(null) }} /> : null}
      </Modal>
    </QueryState>
  )
}
