import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { DepartmentBadge } from '../../../components/shared/DepartmentBadge.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useAssignPackage, useCan, useCurrentClinic, usePackageSession, usePackages, usePatientPackages, usePatients, useSavePackage, useServices } from '../../../hooks/use-clinic.ts'
import { clinicTypeProfile } from '../../../types/clinic-type.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { departments } from '../../../types/department.types.ts'
import type { EnrollmentFormValues, PackageFormValues, SessionPackage } from '../../../types/package.types.ts'
import { fieldError } from '../../../utils/forms.ts'
import { formatDate, formatMoney, todayIso } from '../../../utils/formatDate.ts'
import { packageBalance, packageSize, packageUsage } from '../../../utils/packages.ts'
import { findName, fullName } from '../../../utils/people.ts'
import { matchesSearch } from '../../../utils/search-text.ts'

const packageSchema = z.object({
  department: z.enum(departments),
  name: z.string().trim().min(2, 'min'),
  description: z.string(),
  unit: z.enum(['sessions', 'pulses']),
  sessionCount: z.number(),
  pulseCount: z.number(),
  price: z.number().min(0, 'required'),
  validityMonths: z.number({ error: 'required' }).int().min(1, 'required').max(36, 'required'),
  serviceIds: z.array(z.string()),
  active: z.boolean(),
}).superRefine((value, ctx) => {
  const [field, count] = value.unit === 'pulses' ? ['pulseCount', value.pulseCount] as const : ['sessionCount', value.sessionCount] as const
  if (!Number.isInteger(count) || count < 1) ctx.addIssue({ code: 'custom', message: 'required', path: [field] })
})

const enrollmentSchema = z.object({
  packageId: z.string().min(1, 'required'),
  patientId: z.string().min(1, 'required'),
  purchasedOn: z.string().min(1, 'required'),
})

function today() {
  return todayIso()
}

function PackageForm({ item, onDone }: { item?: SessionPackage; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSavePackage()
  const clinic = useCurrentClinic()
  const departmentOptions = clinicTypeProfile(clinic.data?.type).departments
  const services = (useServices().data ?? []).filter((service) => service.active || item?.serviceIds.includes(service.id))
  const therapyClinic = departmentOptions.includes('therapy')
  const form = useForm<PackageFormValues>({
    resolver: zodResolver(packageSchema),
    defaultValues: {
      department: item?.department ?? departmentOptions[0] ?? 'therapy',
      name: item?.name ?? '',
      description: item?.description ?? '',
      unit: item?.unit ?? 'sessions',
      sessionCount: item?.sessionCount || 8,
      pulseCount: item?.pulseCount || 1000,
      price: item?.price ?? 0,
      // A package saved in days shows its length in whole months.
      validityMonths: item?.validityMonths ?? (item ? Math.max(1, Math.round(item.validityDays / 30)) : 3),
      serviceIds: item?.serviceIds ?? [],
      active: item?.active ?? true,
    },
  })
  const byPulse = useWatch({ control: form.control, name: 'unit' }) === 'pulses'

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={form.handleSubmit((values) => save.mutate({ values, id: item?.id }, {
        onSuccess: () => { toast.success(t('packages.saved')); onDone() },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      }))}
      noValidate
    >
      {departmentOptions.length > 1 ? (
        <Select label={t('departments.label')} options={departmentOptions.map((value) => ({ value, label: t(`departments.${value}`) }))} {...form.register('department')} />
      ) : null}
      <Select label={t('packages.unit')} options={(['sessions', 'pulses'] as const).map((value) => ({ value, label: t(`packages.units.${value}`) }))} {...form.register('unit')} />
      {byPulse ? (
        <Input key="pulses" label={t('packages.pulses')} type="number" min={1} error={fieldError(t, form.formState.errors.pulseCount?.message)} {...form.register('pulseCount', { valueAsNumber: true })} />
      ) : (
        <Input key="sessions" label={t('packages.sessions')} type="number" min={1} error={fieldError(t, form.formState.errors.sessionCount?.message)} {...form.register('sessionCount', { valueAsNumber: true })} />
      )}
      <div className="sm:col-span-2">
        <Input label={t('common.name')} error={fieldError(t, form.formState.errors.name?.message)} required {...form.register('name')} />
      </div>
      <Input label={t('common.price')} type="number" min={0} required {...form.register('price', { valueAsNumber: true })} />
      <Input label={t('packages.validityMonths')} type="number" min={1} max={36} error={fieldError(t, form.formState.errors.validityMonths?.message)} required {...form.register('validityMonths', { valueAsNumber: true })} />
      <fieldset className="sm:col-span-2">
        <legend className="mb-1 text-sm font-medium">{t('packages.coversServices')}</legend>
        <p className="mb-2 text-xs text-slate-500">{byPulse ? t('packages.coversHintPulses') : therapyClinic ? t('packages.coversHintTherapy') : t('packages.coversHint')}</p>
        <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-2 dark:border-slate-700">
          {services.map((service) => (
            <label key={service.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" value={service.id} {...form.register('serviceIds')} />
              {service.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        <Textarea label={t('common.notes')} rows={2} {...form.register('description')} />
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" {...form.register('active')} />
        {t('common.active')}
      </label>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

function AssignForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const packages = usePackages()
  const patients = usePatients()
  const save = useAssignPackage()
  const available = (packages.data ?? []).filter((item) => item.active)
  const form = useForm<EnrollmentFormValues>({
    resolver: zodResolver(enrollmentSchema),
    defaultValues: {
      packageId: available[0]?.id ?? '',
      // Picked on purpose: a preselected patient is too easy to enrol by mistake.
      patientId: '',
      purchasedOn: today(),
    },
  })

  return (
    <form
      className="grid gap-4"
      onSubmit={form.handleSubmit((values) => save.mutate(values, {
        onSuccess: () => { toast.success(t('packages.assigned')); onDone() },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      }))}
      noValidate
    >
      <Select label={t('packages.title')} options={available.map((item) => ({ value: item.id, label: item.name }))} error={fieldError(t, form.formState.errors.packageId?.message)} required {...form.register('packageId')} />
      <Select label={t('common.patient')} searchable options={[{ value: '', label: t('common.select') }, ...(patients.data ?? []).filter((patient) => !patient.deleted).map((patient) => ({ value: patient.id, label: fullName(patient) }))]} error={fieldError(t, form.formState.errors.patientId?.message)} required {...form.register('patientId')} />
      <Input label={t('common.date')} type="date" required {...form.register('purchasedOn')} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

export function PackagesPage() {
  const { t, i18n } = useTranslation()
  const canManage = useCan('catalog.edit')
  const canAssign = useCan('billing.edit')
  const packages = usePackages()
  const enrollments = usePatientPackages()
  const patients = usePatients()
  const useSession = usePackageSession()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const remove = useRecordDelete()
  const [editing, setEditing] = useState<SessionPackage | null>(null)
  const [assigning, setAssigning] = useState(false)
  const serviceNames = new Map((useServices().data ?? []).map((service) => [service.id, service.name]))
  const filtered = (packages.data ?? []).filter((item) => matchesSearch(item.name, search))

  return (
    <QueryState
      isLoading={packages.isLoading || enrollments.isLoading || patients.isLoading}
      isError={packages.isError || enrollments.isError}
      onRetry={() => { void packages.refetch(); void enrollments.refetch() }}
    >
      <PageHeader
        title={t('packages.title')}
        description={t('packages.description')}
        actions={(
          <div className="flex gap-2">
            {canAssign ? <Button variant="secondary" onClick={() => setAssigning(true)}>{t('packages.assign')}</Button> : null}
            {canManage ? <Button onClick={() => setCreating(true)}>{t('packages.add')}</Button> : null}
          </div>
        )}
      />
      <div className="mb-4 max-w-md"><SearchInput label={t('packages.search')} value={search} onChange={setSearch} /></div>
      {filtered.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('packages.empty')} /> : (
        <>
          <DataTable>
            <THead>
              <tr>
                <Th>{t('common.name')}</Th>
                <Th>{t('packages.covers')}</Th>
                <Th>{t('packages.sessions')}</Th>
                <Th>{t('common.price')}</Th>
                <Th>{t('packages.validity')}</Th>
                <Th>{t('common.status')}</Th>
                <Th>{t('common.actions')}</Th>
              </tr>
            </THead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="font-medium">{item.name}</Td>
                  <Td>{item.serviceIds.length ? <span className="text-sm">{item.serviceIds.map((id) => serviceNames.get(id)).filter(Boolean).join('، ')}</span> : <DepartmentBadge department={item.department} />}</Td>
                  <Td>{packageSize(t, item, i18n.language)}</Td>
                  <Td>{formatMoney(item.price, i18n.language)}</Td>
                  <Td>{item.validityMonths ? t('packages.months', { count: item.validityMonths }) : t('packages.days', { count: item.validityDays })}</Td>
                  <Td><StatusBadge status={item.active ? 'active' : 'inactive'} /></Td>
                  <Td>{canManage ? <RecordActions onEdit={() => setEditing(item)} onDelete={() => remove(`/packages/${item.id}`)} /> : null}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {filtered.map((item) => (
              <RecordCard key={item.id} title={item.name} meta={<span>{packageSize(t, item, i18n.language)} · {formatMoney(item.price, i18n.language)}</span>} action={canManage ? <RecordActions onEdit={() => setEditing(item)} onDelete={() => remove(`/packages/${item.id}`)} /> : null} />
            ))}
          </MobileCards>
        </>
      )}

      <h2 className="mb-3 mt-8 text-base font-semibold">{t('packages.enrollments')}</h2>
      {(enrollments.data ?? []).length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('packages.noEnrollments')} /> : (
        <>
        <DataTable>
          <THead>
            <tr>
              <Th>{t('common.patient')}</Th>
              <Th>{t('packages.title')}</Th>
              <Th>{t('packages.remaining')}</Th>
              <Th>{t('packages.expires')}</Th>
              <Th>{t('common.status')}</Th>
              <Th>{t('common.actions')}</Th>
            </tr>
          </THead>
          <tbody>
            {(enrollments.data ?? []).map((item) => {
              const pack = (packages.data ?? []).find((entry) => entry.id === item.packageId)
              const { pulses, left } = packageBalance(item)
              return (
                <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="font-medium">{findName(patients.data, item.patientId)}</Td>
                  <Td>{pack?.name ?? ''}</Td>
                  <Td>{packageUsage(t, item, i18n.language)}</Td>
                  <Td>{formatDate(item.expiresOn, i18n.language)}</Td>
                  <Td><StatusBadge status={item.status} /></Td>
                  <Td>
                    <div className="flex items-center gap-2">
                    {item.invoiceId ? <Link className="text-sm font-medium text-teal-700" to={`/app/billing/${item.invoiceId}`}>{t('packages.openInvoice')}</Link> : null}
                    {canAssign && item.sessionsUsed === 0 && item.pulsesUsed === 0 ? <RecordActions onDelete={() => remove(`/packages/enrollments/${item.id}`)} /> : null}
                    </div>
                    {item.status === 'active' && left > 0 && !pulses ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={useSession.isPending}
                        onClick={() => useSession.mutate(item.id, {
                          onSuccess: () => toast.success(t('packages.sessionUsed')),
                          onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
                        })}
                      >
                        {t('packages.useSession')}
                      </Button>
                    ) : null}
                  </Td>
                </tr>
              )
            })}
          </tbody>
        </DataTable>
        <MobileCards>
          {(enrollments.data ?? []).map((item) => {
            const pack = (packages.data ?? []).find((entry) => entry.id === item.packageId)
            const { pulses, left } = packageBalance(item)
            return (
              <RecordCard
                key={item.id}
                title={findName(patients.data, item.patientId)}
                meta={<p>{pack?.name} · {packageUsage(t, item, i18n.language)} {item.invoiceId ? <Link className="font-medium text-teal-700" to={`/app/billing/${item.invoiceId}`}>{t('packages.openInvoice')}</Link> : null}</p>}
                action={<div className="flex flex-col items-end gap-2">{canAssign && item.sessionsUsed === 0 && item.pulsesUsed === 0 ? <RecordActions onDelete={() => remove(`/packages/enrollments/${item.id}`)} /> : null}{item.status === 'active' && left > 0 && !pulses ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={useSession.isPending}
                    onClick={() => useSession.mutate(item.id, {
                      onSuccess: () => toast.success(t('packages.sessionUsed')),
                      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
                    })}
                  >
                    {t('packages.useSession')}
                  </Button>
                ) : <StatusBadge status={item.status} />}</div>}
              />
            )
          })}
        </MobileCards>
        </>
      )}

      <Modal open={creating || Boolean(editing)} title={editing ? t('packages.edit') : t('packages.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? <PackageForm key={editing?.id ?? 'new'} item={editing ?? undefined} onDone={() => { setCreating(false); setEditing(null) }} /> : null}
      </Modal>
      <Modal open={assigning} title={t('packages.assign')} onClose={() => setAssigning(false)}>
        {assigning ? <AssignForm onDone={() => setAssigning(false)} /> : null}
      </Modal>
    </QueryState>
  )
}
