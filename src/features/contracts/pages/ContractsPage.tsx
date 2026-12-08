import { Download } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { StatCard } from '../../../components/common/StatCard.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Badge, type BadgeTone } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { TabPanel, Tabs } from '../../../components/ui/Tabs.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useCan, useDoctors, useServices } from '../../../hooks/use-clinic.ts'
import { useClaims, useContracts, usePayClaims, useRejectClaim, useRemoveContract, useReopenClaim, useSaveContract, useSubmitClaims } from '../../../hooks/use-contracts.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { claimStatuses, contractKinds, type Claim, type ClaimStatus, type Contract, type ContractFormValues } from '../../../types/contract.types.ts'
import { formatDate, formatMoney, todayIso } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'
import { downloadCsv, toCsv } from '../../patients/utils/export.ts'

const claimTones: Record<ClaimStatus, BadgeTone> = { pending: 'warning', submitted: 'info', paid: 'success', rejected: 'danger' }

function blank(): ContractFormValues {
  return {
    name: '', kind: 'insurance', contactName: '', phone: '', email: '', coveragePercent: 80, maxPerVisit: 0,
    doctorIds: [], serviceIds: [], surgeryDoctorIds: [], requiresApproval: false, validFrom: '', validTo: '', notes: '', active: true,
  }
}

function toggle(list: string[], id: string, on: boolean) {
  return on ? [...new Set([...list, id])] : list.filter((item) => item !== id)
}

function ContractForm({ item, onDone }: { item?: Contract; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveContract()
  const doctors = (useDoctors().data ?? []).filter((doctor) => doctor.status === 'active' || item?.doctorIds.includes(doctor.id) || item?.surgeryDoctorIds.includes(doctor.id))
  const services = (useServices().data ?? []).filter((service) => service.active || item?.serviceIds.includes(service.id))
  const [values, setValues] = useState<ContractFormValues>(() => {
    if (!item) return blank()
    const { id: _id, ...rest } = item
    void _id
    return rest
  })
  const [allDoctors, setAllDoctors] = useState(!item?.doctorIds.length)
  const [allServices, setAllServices] = useState(!item?.serviceIds.length)
  const set = <K extends keyof ContractFormValues>(key: K, value: ContractFormValues[K]) => setValues((current) => ({ ...current, [key]: value }))
  const accepts = (id: string) => allDoctors || values.doctorIds.includes(id)

  function submit(event: FormEvent) {
    event.preventDefault()
    const payload = {
      ...values,
      doctorIds: allDoctors ? [] : values.doctorIds,
      serviceIds: allServices ? [] : values.serviceIds,
      // A doctor who doesn't take the contract can't operate under it.
      surgeryDoctorIds: values.surgeryDoctorIds.filter((id) => allDoctors || values.doctorIds.includes(id)),
    }
    if (!allDoctors && payload.doctorIds.length === 0) {
      toast.error(t('contracts.pickDoctor'))
      return
    }
    if (!allServices && payload.serviceIds.length === 0) {
      toast.error(t('contracts.pickService'))
      return
    }
    save.mutate({ values: payload, id: item?.id }, {
      onSuccess: () => { toast.success(t('contracts.saved')); onDone() },
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    })
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit} noValidate>
      <div className="sm:col-span-2">
        <Input label={t('contracts.name')} placeholder={t('contracts.namePlaceholder')} required minLength={2} value={values.name} onChange={(event) => set('name', event.target.value)} />
      </div>
      <Select label={t('contracts.kind')} value={values.kind} options={contractKinds.map((value) => ({ value, label: t(`contracts.kinds.${value}`) }))} onChange={(event) => set('kind', event.target.value as ContractFormValues['kind'])} />
      <Input label={t('contracts.percent')} type="number" min={0} max={100} value={values.coveragePercent} onChange={(event) => set('coveragePercent', Number(event.target.value))} />
      <Input label={t('contracts.cap')} hint={t('contracts.capHint')} type="number" min={0} value={values.maxPerVisit} onChange={(event) => set('maxPerVisit', Number(event.target.value))} />
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" checked={values.requiresApproval} onChange={(event) => set('requiresApproval', event.target.checked)} />
        {t('contracts.requiresApproval')}
      </label>
      <Input label={t('contracts.validFrom')} type="date" value={values.validFrom} onChange={(event) => set('validFrom', event.target.value)} />
      <Input label={t('contracts.validTo')} type="date" value={values.validTo} onChange={(event) => set('validTo', event.target.value)} />

      <fieldset className="sm:col-span-2">
        <legend className="mb-1 text-sm font-medium">{t('contracts.doctors')}</legend>
        <p className="mb-2 text-xs text-slate-500">{t('contracts.doctorsHint')}</p>
        <label className="mb-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allDoctors} onChange={(event) => setAllDoctors(event.target.checked)} />
          {t('contracts.allDoctors')}
        </label>
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-900">
              <tr><th className="p-2 text-start font-medium">{t('common.doctor')}</th><th className="p-2 font-medium">{t('contracts.acceptsIt')}</th><th className="p-2 font-medium">{t('contracts.operatesUnderIt')}</th></tr>
            </thead>
            <tbody>
              {doctors.map((doctor) => (
                <tr key={doctor.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="p-2"><bdi>{fullName(doctor)}</bdi></td>
                  <td className="p-2 text-center">
                    <input type="checkbox" aria-label={`${t('contracts.acceptsIt')} · ${fullName(doctor)}`} disabled={allDoctors} checked={accepts(doctor.id)} onChange={(event) => set('doctorIds', toggle(values.doctorIds, doctor.id, event.target.checked))} />
                  </td>
                  <td className="p-2 text-center">
                    <input type="checkbox" aria-label={`${t('contracts.operatesUnderIt')} · ${fullName(doctor)}`} disabled={!accepts(doctor.id)} checked={accepts(doctor.id) && values.surgeryDoctorIds.includes(doctor.id)} onChange={(event) => set('surgeryDoctorIds', toggle(values.surgeryDoctorIds, doctor.id, event.target.checked))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>

      <fieldset className="sm:col-span-2">
        <legend className="mb-1 text-sm font-medium">{t('contracts.services')}</legend>
        <label className="mb-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allServices} onChange={(event) => setAllServices(event.target.checked)} />
          {t('contracts.allServices')}
        </label>
        {!allServices ? (
          <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-2 dark:border-slate-700">
            {services.map((service) => (
              <label key={service.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={values.serviceIds.includes(service.id)} onChange={(event) => set('serviceIds', toggle(values.serviceIds, service.id, event.target.checked))} />
                <bdi>{service.name}</bdi>
                {service.surgery ? <Badge tone="info">{t('services.surgery')}</Badge> : null}
              </label>
            ))}
          </div>
        ) : null}
      </fieldset>

      <Input label={t('contracts.contactName')} value={values.contactName} onChange={(event) => set('contactName', event.target.value)} />
      <Input label={t('common.phone')} dir="ltr" value={values.phone} onChange={(event) => set('phone', event.target.value)} />
      <div className="sm:col-span-2">
        <Input label={t('common.email')} type="email" dir="ltr" value={values.email} onChange={(event) => set('email', event.target.value)} />
      </div>
      <div className="sm:col-span-2">
        <Textarea label={t('common.notes')} rows={2} value={values.notes} onChange={(event) => set('notes', event.target.value)} />
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" checked={values.active} onChange={(event) => set('active', event.target.checked)} />
        {t('common.active')}
      </label>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending || values.name.trim().length < 2}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

function ContractsTab() {
  const { t, i18n } = useTranslation()
  const canManage = useCan('catalog.edit')
  const contracts = useContracts()
  const doctors = useDoctors().data ?? []
  const remove = useRemoveContract()
  const [editing, setEditing] = useState<Contract | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<Contract | null>(null)
  const items = contracts.data ?? []
  const doctorList = (ids: string[]) => ids.map((id) => doctors.find((doctor) => doctor.id === id)).filter(Boolean).map((doctor) => fullName(doctor!)).join('، ')
  const terms = (item: Contract) => [
    t('contracts.coverage', { percent: item.coveragePercent }),
    item.maxPerVisit ? t('contracts.upTo', { amount: formatMoney(item.maxPerVisit, i18n.language) }) : '',
    item.requiresApproval ? t('contracts.needsApproval') : '',
  ].filter(Boolean).join(' · ')
  const surgeons = (item: Contract) => (item.surgeryDoctorIds.length ? doctorList(item.surgeryDoctorIds) : t('contracts.noOperations'))
  const close = () => { setCreating(false); setEditing(null) }

  return (
    <QueryState isLoading={contracts.isLoading} isError={contracts.isError} onRetry={() => void contracts.refetch()}>
      {canManage ? <div className="mb-4 flex justify-end"><Button onClick={() => setCreating(true)}>{t('contracts.add')}</Button></div> : null}
      {items.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('contracts.empty')} /> : (
        <>
          <DataTable>
            <THead>
              <tr>
                <Th>{t('contracts.name')}</Th>
                <Th>{t('contracts.terms')}</Th>
                <Th>{t('contracts.doctors')}</Th>
                <Th>{t('contracts.operations')}</Th>
                <Th>{t('contracts.validTo')}</Th>
                <Th>{t('common.status')}</Th>
                <Th>{t('common.actions')}</Th>
              </tr>
            </THead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="font-medium"><bdi>{item.name}</bdi><span className="block text-xs font-normal text-slate-500">{t(`contracts.kinds.${item.kind}`)}</span></Td>
                  <Td className="text-sm">{terms(item)}</Td>
                  <Td className="text-sm">{item.doctorIds.length ? doctorList(item.doctorIds) : t('contracts.allDoctors')}</Td>
                  <Td className="text-sm">{surgeons(item)}</Td>
                  <Td>{item.validTo ? formatDate(item.validTo, i18n.language) : '—'}</Td>
                  <Td><StatusBadge status={item.active ? 'active' : 'inactive'} /></Td>
                  <Td>{canManage ? <RecordActions onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} /> : null}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {items.map((item) => (
              <RecordCard
                key={item.id}
                title={item.name}
                meta={<p>{terms(item)}<br />{t('contracts.operations')}: {surgeons(item)}</p>}
                action={canManage ? <RecordActions onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} /> : <StatusBadge status={item.active ? 'active' : 'inactive'} />}
              />
            ))}
          </MobileCards>
        </>
      )}
      <Modal open={creating || Boolean(editing)} title={editing ? t('contracts.edit') : t('contracts.add')} onClose={close}>
        {creating || editing ? <ContractForm key={editing?.id ?? 'new'} item={editing ?? undefined} onDone={close} /> : null}
      </Modal>
      <ConfirmDialog
        open={deleting !== null}
        title={t('contracts.deleteTitle')}
        message={t('contracts.deleteMessage', { name: deleting?.name ?? '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(deleting.id, {
            onSuccess: () => { toast.success(t('contracts.deleted')); setDeleting(null) },
            onError: (error) => { toast.error(getApiErrorMessage(error, t('common.errorMessage'))); setDeleting(null) },
          })
        }}
      />
    </QueryState>
  )
}

type DateAction = { kind: 'submit' | 'pay'; ids: string[] } | { kind: 'reject'; ids: [string] }

function ClaimAction({ action, onDone }: { action: DateAction; onDone: () => void }) {
  const { t } = useTranslation()
  const submit = useSubmitClaims()
  const pay = usePayClaims()
  const reject = useRejectClaim()
  const [date, setDate] = useState(todayIso())
  const [note, setNote] = useState('')
  const pending = submit.isPending || pay.isPending || reject.isPending
  const done = { onSuccess: () => { toast.success(t('contracts.claimsUpdated')); onDone() }, onError: (error: unknown) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (action.kind === 'submit') submit.mutate({ ids: action.ids, date }, done)
        else if (action.kind === 'pay') pay.mutate({ ids: action.ids, date, note: note.trim() }, done)
        else reject.mutate({ id: action.ids[0], note: note.trim(), date }, done)
      }}
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{t(`contracts.actionHint.${action.kind}`, { count: action.ids.length })}</p>
      <Input label={t('common.date')} type="date" max={todayIso()} required value={date} onChange={(event) => setDate(event.target.value)} />
      {action.kind !== 'submit' ? (
        <Input label={action.kind === 'reject' ? t('contracts.rejectReason') : t('contracts.payNote')} required={action.kind === 'reject'} minLength={action.kind === 'reject' ? 2 : 0} value={note} onChange={(event) => setNote(event.target.value)} />
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={pending || (action.kind === 'reject' && note.trim().length < 2)}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

function ClaimsTab({ initialContract }: { initialContract: string }) {
  const { t, i18n } = useTranslation()
  const contracts = useContracts().data ?? []
  const [contractId, setContractId] = useState(initialContract)
  const [status, setStatus] = useState<ClaimStatus | ''>('')
  const monthStart = `${todayIso().slice(0, 7)}-01`
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(todayIso())
  const claims = useClaims({ contractId: contractId || undefined, status: status || undefined, from, to })
  const reopen = useReopenClaim()
  // Sending and paying write payments; rejecting and reopening undo them.
  const canBill = useCan('billing.edit')
  const canRefund = useCan('billing.refund')
  const [selected, setSelected] = useState<string[]>([])
  const [action, setAction] = useState<DateAction | null>(null)
  const items = claims.data?.items ?? []
  const totals = claims.data?.totals
  const money = (value: number) => formatMoney(value, i18n.language)
  const chosen = items.filter((item) => selected.includes(item.invoiceId))
  // Only rows still on screen: a filter or a reopen can drop rows the user ticked earlier.
  const chosenIds = chosen.map((item) => item.invoiceId)
  const canSend = chosen.length > 0 && chosen.every((item) => item.claim.status === 'pending')
  const canPay = chosen.length > 0 && chosen.every((item) => ['pending', 'submitted'].includes(item.claim.status))
  const amountOf = (item: Claim) => (item.claim.status === 'rejected' ? item.claim.rejectedAmount : item.contractShare)

  function exportStatement() {
    const header = [t('contracts.invoice'), t('contracts.visitDate'), t('common.patient'), t('contracts.memberNumber'), t('contracts.approvalNumber'), t('common.doctor'), t('common.service'), t('common.total'), t('contracts.claimAmount'), t('contracts.patientShare'), t('contracts.claimStatus')]
    const rows = items.map((item) => [item.number, item.visitDate, item.patientName, item.memberNumber, item.approvalNumber, item.doctorName, item.serviceName, item.total, amountOf(item), item.patientShare, t(`contracts.claimStatuses.${item.claim.status}`)])
    const name = contracts.find((item) => item.id === contractId)?.name ?? 'all'
    downloadCsv(`claims-${name}-${from}-${to}.csv`, toCsv([header, ...rows, [], ['', '', '', '', '', '', t('common.total'), '', totals?.claimed ?? 0]]))
  }

  function reopenClaim(item: Claim) {
    reopen.mutate(item.invoiceId, {
      onSuccess: () => {
        setSelected((ids) => ids.filter((id) => id !== item.invoiceId))
        toast.success(t('contracts.claimsUpdated'))
      },
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    })
  }

  const rowActions = (item: Claim) => (
    <div className="flex flex-wrap gap-1">
      {canRefund && ['pending', 'submitted'].includes(item.claim.status) ? (
        <Button variant="ghost" size="sm" onClick={() => setAction({ kind: 'reject', ids: [item.invoiceId] })}>{t('contracts.reject')}</Button>
      ) : null}
      {canRefund && ['paid', 'rejected'].includes(item.claim.status) ? (
        <Button variant="ghost" size="sm" disabled={reopen.isPending} onClick={() => reopenClaim(item)}>{t('contracts.reopen')}</Button>
      ) : null}
    </div>
  )

  return (
    <div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select label={t('contracts.title')} value={contractId} options={[{ value: '', label: t('contracts.allContracts') }, ...contracts.map((item) => ({ value: item.id, label: item.name }))]} onChange={(event) => { setContractId(event.target.value); setSelected([]) }} />
        <Select label={t('contracts.claimStatus')} value={status} options={[{ value: '', label: t('contracts.allStatuses') }, ...claimStatuses.map((value) => ({ value, label: t(`contracts.claimStatuses.${value}`) }))]} onChange={(event) => { setStatus(event.target.value as ClaimStatus | ''); setSelected([]) }} />
        <Input label={t('contracts.from')} type="date" value={from} onChange={(event) => { setFrom(event.target.value); setSelected([]) }} />
        <Input label={t('contracts.to')} type="date" value={to} onChange={(event) => { setTo(event.target.value); setSelected([]) }} />
      </div>
      {totals ? (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label={t('contracts.totals.pending')} value={money(totals.pending)} tone="amber" />
          <StatCard label={t('contracts.totals.submitted')} value={money(totals.submitted)} tone="sky" />
          <StatCard label={t('contracts.totals.paid')} value={money(totals.paid)} tone="emerald" />
          <StatCard label={t('contracts.totals.rejected')} value={money(totals.rejected)} tone="rose" />
        </div>
      ) : null}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {canBill ? (
          <>
            <Button variant="secondary" disabled={!canSend} onClick={() => setAction({ kind: 'submit', ids: chosenIds })}>{t('contracts.markSent', { count: chosen.length })}</Button>
            <Button disabled={!canPay} onClick={() => setAction({ kind: 'pay', ids: chosenIds })}>{t('contracts.markPaid', { count: chosen.length })}</Button>
          </>
        ) : null}
        <Button variant="ghost" disabled={items.length === 0} onClick={exportStatement}>
          <Download className="me-2 size-4" aria-hidden />
          {t('contracts.exportStatement')}
        </Button>
      </div>
      <QueryState isLoading={claims.isLoading} isError={claims.isError} onRetry={() => void claims.refetch()}>
        {items.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('contracts.noClaims')} /> : (
          <>
            <DataTable>
              <THead>
                <tr>
                  <Th>
                    <input
                      type="checkbox"
                      aria-label={t('contracts.selectAll')}
                      checked={selected.length > 0 && selected.length === items.length}
                      onChange={(event) => setSelected(event.target.checked ? items.map((item) => item.invoiceId) : [])}
                    />
                  </Th>
                  <Th>{t('contracts.invoice')}</Th>
                  <Th>{t('common.patient')}</Th>
                  <Th>{t('common.service')}</Th>
                  <Th>{t('contracts.claimAmount')}</Th>
                  <Th>{t('contracts.patientShare')}</Th>
                  <Th>{t('contracts.claimStatus')}</Th>
                  <Th>{t('common.actions')}</Th>
                </tr>
              </THead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.invoiceId} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <Td><input type="checkbox" aria-label={item.number} checked={selected.includes(item.invoiceId)} onChange={(event) => setSelected(toggle(selected, item.invoiceId, event.target.checked))} /></Td>
                    <Td>
                      <Link className="font-medium text-teal-700 dark:text-teal-300" to={`/app/billing/${item.invoiceId}`}>{item.number}</Link>
                      <span className="block text-xs text-slate-500">{formatDate(item.visitDate, i18n.language)}{item.approvalNumber ? <> · <span dir="ltr">{item.approvalNumber}</span></> : null}</span>
                    </Td>
                    <Td>
                      <bdi>{item.patientName}</bdi>
                      <span className="block text-xs text-slate-500">{[!contractId ? item.contractName : '', item.memberNumber].filter(Boolean).join(' · ')}</span>
                    </Td>
                    <Td>
                      <bdi>{item.serviceName}</bdi> {item.surgery ? <Badge tone="info">{t('services.surgery')}</Badge> : null}
                      <span className="block text-xs text-slate-500"><bdi>{item.doctorName}</bdi></span>
                    </Td>
                    <Td className="font-medium">{money(amountOf(item))}</Td>
                    <Td>{money(item.patientShare)}</Td>
                    <Td>
                      <Badge tone={claimTones[item.claim.status]}>{t(`contracts.claimStatuses.${item.claim.status}`)}</Badge>
                      {item.claim.note ? <span className="mt-1 block text-xs text-slate-500"><bdi>{item.claim.note}</bdi></span> : null}
                    </Td>
                    <Td>{rowActions(item)}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <MobileCards>
              {items.map((item) => (
                <RecordCard
                  key={item.invoiceId}
                  title={`${item.patientName} · ${money(amountOf(item))}`}
                  meta={(
                    <div className="space-y-1">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={selected.includes(item.invoiceId)} onChange={(event) => setSelected(toggle(selected, item.invoiceId, event.target.checked))} />
                        <Link className="font-medium text-teal-700" to={`/app/billing/${item.invoiceId}`}>{item.number}</Link>
                      </label>
                      <p><bdi>{item.serviceName}</bdi> · <bdi>{item.doctorName}</bdi></p>
                    </div>
                  )}
                  action={<div className="flex flex-col items-end gap-1"><Badge tone={claimTones[item.claim.status]}>{t(`contracts.claimStatuses.${item.claim.status}`)}</Badge>{rowActions(item)}</div>}
                />
              ))}
            </MobileCards>
          </>
        )}
      </QueryState>
      <Modal open={action !== null} title={action ? t(`contracts.actionTitle.${action.kind}`) : ''} onClose={() => setAction(null)}>
        {action ? <ClaimAction action={action} onDone={() => { setAction(null); setSelected([]) }} /> : null}
      </Modal>
    </div>
  )
}

/** Insurance, company and syndicate contracts, and the claims sent to them. */
export function ContractsPage() {
  const { t } = useTranslation()
  const canClaims = useCan('finance.view')
  const [params, setParams] = useSearchParams()
  const tab = canClaims && params.get('tab') === 'claims' ? 'claims' : 'contracts'
  const tabs = [{ id: 'contracts', label: t('contracts.title') }, ...(canClaims ? [{ id: 'claims', label: t('contracts.claims') }] : [])]

  return (
    <div>
      <PageHeader title={t('contracts.pageTitle')} description={t('contracts.description')} />
      <Tabs tabs={tabs} value={tab} label={t('contracts.pageTitle')} onValueChange={(value) => setParams(value === 'claims' ? { tab: 'claims' } : {}, { replace: true })}>
        <TabPanel value="contracts"><ContractsTab /></TabPanel>
        {canClaims ? <TabPanel value="claims"><ClaimsTab initialContract={params.get('contractId') ?? ''} /></TabPanel> : null}
      </Tabs>
    </div>
  )
}
