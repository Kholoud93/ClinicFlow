import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { Pagination } from '../../../components/shared/Pagination.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useCanPrescribe, useDrugs, useSaveDrug } from '../../../hooks/use-clinic.ts'
import { usePagedItems } from '../../../hooks/use-paged-items.ts'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { ClinicDrug, ClinicDrugValues } from '../../../types/prescription.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatNumber } from '../../../utils/formatDate.ts'
import { foldText } from '../../../utils/search-text.ts'

const empty: ClinicDrugValues = { name: '', ingredient: '', strength: '', form: '', dose: '', frequency: '', duration: '', instructions: '', hidden: false }

function DrugForm({ drug, onDone }: { drug: ClinicDrug | null; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveDrug()
  const [values, setValues] = useState<ClinicDrugValues>(drug ? { ...drug } : empty)
  const set = (key: keyof ClinicDrugValues) => (event: { target: { value: string } }) => setValues({ ...values, [key]: event.target.value })
  const valid = values.name.trim().length >= 2

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid) return
    const { hidden, ...fields } = values
    save.mutate(
      { values: drug ? fields : { ...fields, hidden }, id: drug?.id },
      {
        onSuccess: () => {
          toast.success(t('drugs.saved'))
          onDone()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t('drugs.name')} dir="ltr" className="text-end" value={values.name} onChange={set('name')} required />
        <Input label={t('drugs.ingredient')} dir="ltr" className="text-end" value={values.ingredient} onChange={set('ingredient')} />
        <Input label={t('prescriptions.strength')} dir="ltr" className="text-end" placeholder="50 mg" value={values.strength} onChange={set('strength')} />
        <Input label={t('prescriptions.form')} value={values.form} onChange={set('form')} />
      </div>
      <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-3 dark:border-slate-700">
        <legend className="px-1 text-sm font-semibold">{t('drugs.usual')}</legend>
        <Input label={t('prescriptions.dose')} value={values.dose} onChange={set('dose')} />
        <Input label={t('prescriptions.frequency')} value={values.frequency} onChange={set('frequency')} />
        <Input label={t('prescriptions.duration')} value={values.duration} onChange={set('duration')} />
        <div className="sm:col-span-3">
          <Input label={t('prescriptions.instructions')} value={values.instructions} onChange={set('instructions')} />
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={!valid || save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
      </div>
    </form>
  )
}

/** The clinic's own drug list: what the prescription form suggests, with the usual dose for each. */
export function DrugList() {
  const { t, i18n } = useTranslation()
  const drugs = useDrugs()
  const canEdit = useCanPrescribe()
  const save = useSaveDrug()
  const remove = useRecordDelete()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<ClinicDrug | 'new' | null>(null)
  const term = foldText(search)
  const filtered = (drugs.data ?? []).filter((drug) => foldText(`${drug.name} ${drug.ingredient}`).includes(term))
  const page = usePagedItems(filtered, search, 25)
  const usual = (drug: ClinicDrug) => [drug.dose, drug.frequency, drug.duration].filter(Boolean).join(' · ')
  const toggle = (drug: ClinicDrug) =>
    save.mutate({ values: { hidden: !drug.hidden }, id: drug.id }, { onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) })
  const actions = (drug: ClinicDrug) =>
    canEdit ? (
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={() => toggle(drug)}>{drug.hidden ? t('drugs.show') : t('drugs.hide')}</Button>
        <RecordActions onEdit={() => setEditing(drug)} onDelete={() => remove(`/drugs/${drug.id}`)} />
      </div>
    ) : null

  return (
    <QueryState isLoading={drugs.isLoading} isError={drugs.isError} onRetry={() => void drugs.refetch()}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="w-full max-w-md"><SearchInput label={t('drugs.search')} value={search} onChange={setSearch} /></div>
        {canEdit ? <Button onClick={() => setEditing('new')}>{t('drugs.add')}</Button> : null}
      </div>
      <p className="mb-3 text-sm font-medium">{t('drugs.count', { count: filtered.length })}</p>
      {filtered.length === 0 ? (
        <EmptyState title={t('common.emptyTitle')} description={t('drugs.empty')} />
      ) : (
        <>
          <DataTable>
            <THead>
              <tr>
                <Th>{t('drugs.name')}</Th><Th>{t('drugs.ingredient')}</Th><Th>{t('prescriptions.form')}</Th><Th>{t('drugs.usual')}</Th><Th>{t('drugs.uses')}</Th><Th>{t('common.actions')}</Th>
              </tr>
            </THead>
            <tbody>
              {page.items.map((drug) => (
                <tr key={drug.id} className={cn('border-b border-slate-100 last:border-0 dark:border-slate-800', drug.hidden && 'opacity-60')}>
                  <Td className="font-medium">
                    <span dir="ltr">{[drug.name, drug.strength].filter(Boolean).join(' ')}</span>
                    {drug.hidden ? <span className="ms-2"><Badge tone="neutral">{t('drugs.hidden')}</Badge></span> : null}
                  </Td>
                  <Td><span dir="ltr">{drug.ingredient || '—'}</span></Td>
                  <Td>{drug.form || '—'}</Td>
                  <Td>{usual(drug) || '—'}</Td>
                  <Td>{formatNumber(drug.uses, i18n.language)}</Td>
                  <Td>{actions(drug)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {page.items.map((drug) => (
              <RecordCard
                key={drug.id}
                title={<span dir="ltr">{[drug.name, drug.strength].filter(Boolean).join(' ')}</span>}
                meta={
                  <>
                    <p>{[drug.ingredient, drug.form].filter(Boolean).join(' · ')}</p>
                    {usual(drug) ? <p>{usual(drug)}</p> : null}
                    {drug.hidden ? <Badge tone="neutral">{t('drugs.hidden')}</Badge> : null}
                  </>
                }
                action={actions(drug) ?? undefined}
              />
            ))}
          </MobileCards>
          <Pagination page={page.page} pages={page.pages} onPage={page.setPage} />
        </>
      )}
      <Modal wide open={editing !== null} title={editing === 'new' ? t('drugs.add') : t('drugs.edit')} onClose={() => setEditing(null)}>
        {editing !== null ? <DrugForm key={editing === 'new' ? 'new' : editing.id} drug={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </QueryState>
  )
}
