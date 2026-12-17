import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { DepartmentBadge } from '../../../components/shared/DepartmentBadge.tsx'
import { DepartmentFilter, type DepartmentFilterValue } from '../../../components/shared/DepartmentFilter.tsx'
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
import { useCurrentClinic, useSaveSpecialty, useSpecialties } from '../../../hooks/use-clinic.ts'
import { clinicTypeProfile } from '../../../types/clinic-type.ts'
import type { Specialty, SpecialtyFormValues } from '../../../types/catalog.types.ts'
import { departments } from '../../../types/department.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'
import { matchesSearch } from '../../../utils/search-text.ts'

const schema = z.object({
  department: z.enum(departments),
  name: z.string().trim().min(2, 'min'),
  description: z.string().trim().min(2, 'min'),
  active: z.boolean(),
})

function SpecialtyForm({ specialty, onDone }: { specialty?: Specialty; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveSpecialty()
  const clinic = useCurrentClinic()
  const departmentOptions = clinicTypeProfile(clinic.data?.type).departments
  const form = useForm<SpecialtyFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      department: specialty?.department ?? departmentOptions[0] ?? 'general',
      name: specialty ? contentText(t, specialty.nameKey, specialty.name) : '',
      description: specialty ? contentText(t, specialty.descriptionKey, specialty.description) : '',
      active: specialty?.active ?? true,
    },
  })

  return (
    <form className="space-y-4" onSubmit={form.handleSubmit((values) => save.mutate({ values, id: specialty?.id }, { onSuccess: () => { toast.success(t('specialties.saved')); onDone() } }))} noValidate>
      {departmentOptions.length > 1 ? (
        <Select label={t('departments.label')} options={departmentOptions.map((value) => ({ value, label: t(`departments.${value}`) }))} {...form.register('department')} />
      ) : null}
      <Input label={t('specialties.name')} error={fieldError(t, form.formState.errors.name?.message)} {...form.register('name')} />
      <Textarea label={t('common.description')} error={fieldError(t, form.formState.errors.description?.message)} {...form.register('description')} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...form.register('active')} />
        {t('common.active')}
      </label>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

// Departments a medical centre or hospital commonly opens, offered as one-tap additions.
const PRESETS = ['surgery', 'operations', 'cardiology', 'orthopedics', 'internal', 'pediatrics', 'gynecology', 'urology', 'ent', 'ophthalmology'] as const

function QuickAdd({ existing }: { existing: string[] }) {
  const { t } = useTranslation()
  const save = useSaveSpecialty()
  const names = new Set(existing.map((name) => name.trim()))
  const missing = PRESETS.filter((key) => !names.has(t(`specialties.presets.${key}.name`)))
  if (missing.length === 0) return null
  return (
    <div className="mb-4 rounded-2xl border border-dashed border-slate-300 p-4 dark:border-slate-700">
      <p className="text-sm font-medium">{t('specialties.quickAdd')}</p>
      <p className="mb-3 text-xs text-slate-500">{t('specialties.quickAddHint')}</p>
      <div className="flex flex-wrap gap-2">
        {missing.map((key) => (
          <Button
            key={key}
            variant="secondary"
            size="sm"
            disabled={save.isPending}
            onClick={() => save.mutate(
              { values: { department: 'general', name: t(`specialties.presets.${key}.name`), description: t(`specialties.presets.${key}.description`), active: true } },
              { onSuccess: () => toast.success(t('specialties.saved')) },
            )}
          >
            + {t(`specialties.presets.${key}.name`)}
          </Button>
        ))}
      </div>
    </div>
  )
}

export function SpecialtiesPage() {
  const { t } = useTranslation()
  const clinic = useCurrentClinic()
  const mentalHealth = clinicTypeProfile(clinic.data?.type).departments.includes('psychiatry')
  const query = useSpecialties()
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState<DepartmentFilterValue>('all')
  const [editing, setEditing] = useState<Specialty | null>(null)
  const [creating, setCreating] = useState(false)
  const remove = useRecordDelete(undefined, undefined, (count) => t('specialties.doctorsStopped', { count }))
  const live = (query.data ?? []).filter((item) => !item.deleted)
  const filtered = live.filter((item) => department === 'all' || item.department === department).filter((item) => matchesSearch(contentText(t, item.nameKey, item.name), search))

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
      <PageHeader title={t('specialties.title')} description={t(mentalHealth ? 'specialties.description' : 'specialties.generalDescription')} actions={<Button onClick={() => setCreating(true)}>{t('specialties.add')}</Button>} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-md"><SearchInput label={t('specialties.search')} value={search} onChange={setSearch} /></div>
        <DepartmentFilter value={department} onChange={setDepartment} />
      </div>
      {!mentalHealth && query.data ? <QuickAdd existing={live.map((item) => contentText(t, item.nameKey, item.name))} /> : null}
      {filtered.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('specialties.empty')} /> : (
        <>
          <DataTable>
            <THead><tr><Th>{t('common.name')}</Th><Th>{t('departments.label')}</Th><Th>{t('common.description')}</Th><Th>{t('common.status')}</Th><Th>{t('common.actions')}</Th></tr></THead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="font-medium">{contentText(t, item.nameKey, item.name)}</Td>
                  <Td><DepartmentBadge department={item.department} /></Td>
                  <Td>{contentText(t, item.descriptionKey, item.description)}</Td>
                  <Td><StatusBadge status={item.active ? 'active' : 'inactive'} /></Td>
                  <Td><RecordActions onEdit={() => setEditing(item)} onDelete={() => remove(`/specialties/${item.id}`)} /></Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {filtered.map((item) => (
              <RecordCard key={item.id} title={contentText(t, item.nameKey, item.name)} meta={<div className="flex gap-2"><DepartmentBadge department={item.department} /><StatusBadge status={item.active ? 'active' : 'inactive'} /></div>} action={<RecordActions onEdit={() => setEditing(item)} onDelete={() => remove(`/specialties/${item.id}`)} />} />
            ))}
          </MobileCards>
        </>
      )}
      <Modal open={creating || Boolean(editing)} title={editing ? t('specialties.edit') : t('specialties.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? <SpecialtyForm key={editing?.id ?? 'new'} specialty={editing ?? undefined} onDone={() => { setCreating(false); setEditing(null) }} /> : null}
      </Modal>
    </QueryState>
  )
}
