import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { StatCard } from '../../../components/common/StatCard.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { TabPanel, Tabs } from '../../../components/ui/Tabs.tsx'
import { useCan, useCurrentClinic, useDoctors, useMyClinicRole, useStaff, useEarnings, useExpenses, useInvoices, usePatients, usePayments, useProfit, useSaveExpense, useSaveOnlineShare, useSaveShare, useSaveStaffCuts, useServices, useStaffCuts, useYearSummary } from '../../../hooks/use-clinic.ts'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import {
  expenseCategories,
  paymentMethods,
  type ClinicianEarnings,
  type ClinicianShare,
  type EarningsMode,
  type OnlineShare,
  type Expense,
  type ExpenseFormValues,
  type StaffCut,
  type StaffEarnings,
} from '../../../types/billing.types.ts'
import { cn } from '../../../utils/cn.ts'
import { clinicTodayIso, formatDate, formatMoney, formatMonth, formatNumber, todayIso } from '../../../utils/formatDate.ts'
import { findName, fullName } from '../../../utils/people.ts'
import { UsdAccounts } from '../components/UsdAccounts.tsx'
import { doctorSheet } from '../utils/doctor-sheet.ts'
import { useAestheticClinic } from '../../../hooks/use-specialty-tools.ts'
import { clinicApi } from '../../../services/clinic-api.ts'
import { downloadXlsx } from '../../../utils/xlsx.ts'

/** First and last day of a 'YYYY-MM' month. */
function monthRange(month: string) {
  const [year, index] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }
}

function ExpenseForm({ expense, onDone }: { expense?: Expense; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveExpense()
  const [values, setValues] = useState<ExpenseFormValues>({
    category: expense?.category ?? 'rent',
    description: expense?.description ?? '',
    amount: expense?.amount ?? 0,
    method: expense?.method ?? 'cash',
    paidOn: expense?.paidOn ?? todayIso(),
    notes: expense?.notes ?? '',
  })
  const valid = values.description.trim().length >= 2 && values.amount > 0 && Boolean(values.paidOn)

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid) return
        save.mutate(
          { values: { ...values, description: values.description.trim() }, id: expense?.id },
          {
            onSuccess: () => {
              toast.success(t('finance.expenseSaved'))
              onDone()
            },
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          },
        )
      }}
    >
      <Select
        label={t('finance.category')}
        value={values.category}
        options={expenseCategories.map((item) => ({ value: item, label: t(`finance.categories.${item}`) }))}
        onChange={(event) => setValues({ ...values, category: event.target.value as ExpenseFormValues['category'] })}
      />
      <Input label={t('common.description')} value={values.description} onChange={(event) => setValues({ ...values, description: event.target.value })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t('common.amount')} type="number" min={1} value={values.amount || ''} onChange={(event) => setValues({ ...values, amount: Number(event.target.value) })} />
        <Input label={t('common.date')} type="date" value={values.paidOn} onChange={(event) => setValues({ ...values, paidOn: event.target.value })} />
      </div>
      <Select
        label={t('common.method')}
        value={values.method}
        options={paymentMethods.map((method) => ({ value: method, label: t(`methods.${method}`) }))}
        onChange={(event) => setValues({ ...values, method: event.target.value as ExpenseFormValues['method'] })}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={!valid || save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

/** Money that came in during the month: each payment and refund, with its invoice. */
function IncomeList({ from, to }: { from: string; to: string }) {
  const { t, i18n } = useTranslation()
  const payments = usePayments()
  const invoices = useInvoices()
  const patients = usePatients()
  const money = (value: number) => formatMoney(value, i18n.language)
  const rows = (payments.data ?? []).filter((item) => item.currency !== 'USD' && item.paidOn >= from && item.paidOn <= to).sort((a, b) => b.paidOn.localeCompare(a.paidOn))
  const invoiceOf = (id: string) => (invoices.data ?? []).find((item) => item.id === id)
  const patientOf = (invoiceId: string) => {
    const invoice = invoiceOf(invoiceId)
    return invoice ? findName(patients.data ?? [], invoice.patientId) : ''
  }
  const total = rows.reduce((sum, item) => sum + (item.kind === 'refund' ? -item.amount : item.amount), 0)
  // The owner (or an admin) clears money entered by mistake: the invoice goes with all its payments.
  const myRole = useMyClinicRole()
  const canWipe = myRole === 'owner' || myRole === 'admin'
  const remove = useRecordDelete()
  const wipe = (item: { id: string; invoiceId: string }) => (
    <RecordActions
      deleteMessage={item.invoiceId ? t('finance.deleteInvoiceAll') : undefined}
      onDelete={() => remove(item.invoiceId ? `/invoices/${item.invoiceId}/with-payments` : `/payments/${item.id}`)}
    />
  )

  return (
    <QueryState isLoading={payments.isLoading} isError={payments.isError} onRetry={() => void payments.refetch()}>
      {rows.length === 0 ? (
        <EmptyState title={t('common.emptyTitle')} description={t('finance.noIncome')} />
      ) : (
        <>
          <DataTable>
            <THead><tr><Th>{t('common.date')}</Th><Th>{t('finance.invoice')}</Th><Th>{t('finance.patient')}</Th><Th>{t('common.method')}</Th><Th>{t('common.amount')}</Th>{canWipe ? <Th>{t('common.actions')}</Th> : null}</tr></THead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td>{formatDate(item.paidOn, i18n.language)}</Td>
                  <Td><Link className="text-teal-700 dark:text-teal-300" to={`/app/billing/${item.invoiceId}`}>{invoiceOf(item.invoiceId)?.number ?? '—'}</Link></Td>
                  <Td>{patientOf(item.invoiceId)}</Td>
                  <Td>{t(`methods.${item.method}`)}</Td>
                  <Td className={item.kind === 'refund' ? 'text-rose-600' : ''}>{item.kind === 'refund' ? `-${money(item.amount)}` : money(item.amount)}</Td>
                  {canWipe ? <Td>{wipe(item)}</Td> : null}
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {rows.map((item) => (
              <RecordCard
                key={item.id}
                title={`${invoiceOf(item.invoiceId)?.number ?? ''} ${patientOf(item.invoiceId)}`.trim()}
                meta={<p>{formatDate(item.paidOn, i18n.language)} · {t(`methods.${item.method}`)}</p>}
                action={<span className="flex items-center gap-1"><span className={cn('font-semibold', item.kind === 'refund' && 'text-rose-600')}>{item.kind === 'refund' ? `-${money(item.amount)}` : money(item.amount)}</span>{canWipe ? wipe(item) : null}</span>}
              />
            ))}
          </MobileCards>
          <p className="mt-4 text-sm font-semibold">{t('finance.incomeTotal')}: {money(total)}</p>
        </>
      )}
    </QueryState>
  )
}

/** Each month of the year: what came in, what went out and what was left. */
function YearView({ year, onYear, onMonth }: { year: number; onYear: (year: number) => void; onMonth: (month: string) => void }) {
  const { t, i18n } = useTranslation()
  const summary = useYearSummary(year)
  const money = (value: number) => formatMoney(value, i18n.language)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={() => onYear(year - 1)}>{year - 1}</Button>
        <span className="px-2 text-base font-semibold">{year}</span>
        <Button variant="secondary" onClick={() => onYear(year + 1)}>{year + 1}</Button>
      </div>
      <QueryState isLoading={summary.isLoading} isError={summary.isError} onRetry={() => void summary.refetch()}>
        {summary.data ? (
          <>
            <div className="stagger grid gap-4 sm:grid-cols-3">
              <StatCard tone="emerald" label={t('finance.income')} value={money(summary.data.income)} />
              <StatCard tone="sky" label={t('finance.expenses')} value={money(summary.data.expenses)} />
              <StatCard tone="violet" label={t('finance.net')} value={money(summary.data.net)} />
            </div>
            <DataTable>
              <THead><tr><Th>{t('finance.month')}</Th><Th>{t('finance.income')}</Th><Th>{t('finance.expenses')}</Th><Th>{t('finance.net')}</Th></tr></THead>
              <tbody>
                {summary.data.months.map((row) => (
                  <tr key={row.month} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <Td>
                      <button type="button" className="font-medium text-teal-700 hover:underline dark:text-teal-300" onClick={() => onMonth(row.month)}>
                        {formatMonth(row.month, i18n.language)}
                      </button>
                    </Td>
                    <Td>{money(row.income)}</Td>
                    <Td>{money(row.expenses)}</Td>
                    <Td className={cn('font-semibold', row.net < 0 ? 'text-rose-600' : 'text-emerald-700')}>{money(row.net)}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <MobileCards>
              {summary.data.months.map((row) => (
                <RecordCard
                  key={row.month}
                  title={formatMonth(row.month, i18n.language)}
                  meta={<p>{t('finance.income')}: {money(row.income)} · {t('finance.expenses')}: {money(row.expenses)}</p>}
                  action={<span className={cn('font-semibold', row.net < 0 ? 'text-rose-600' : 'text-emerald-700')}>{money(row.net)}</span>}
                />
              ))}
            </MobileCards>
          </>
        ) : null}
      </QueryState>
    </div>
  )
}

function ShareForm({ row, onDone }: { row: ClinicianEarnings; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveShare()
  const saveOnline = useSaveOnlineShare()
  const [share, setShare] = useState<ClinicianShare>(row.share)
  const [online, setOnline] = useState<OnlineShare>(row.onlineShare)
  // Online pay only for a clinician who has an online session among their services.
  const doctors = useDoctors()
  const services = useServices()
  const serviceIds = doctors.data?.find((doctor) => doctor.id === row.doctorId)?.serviceIds ?? []
  const offersOnline = Boolean(services.data?.some((item) => item.mode === 'online' && serviceIds.includes(item.id)))
  const valid = share.type === 'none' || (share.value >= 0 && (share.type !== 'percent' || share.value <= 100))
  const valueLabel = { none: '', percent: t('finance.sharePercent'), fixed: t('finance.shareFixed'), 'clinic-fixed': t('finance.shareClinicFixed') }[share.type]

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid) return
        save.mutate(
          { doctorId: row.doctorId, share },
          {
            onSuccess: () =>
              saveOnline.mutate(
                { doctorId: row.doctorId, share: { ...online, valueUsd: 0 } },
                {
                  onSuccess: () => {
                    toast.success(t('finance.shareSaved'))
                    onDone()
                  },
                  onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
                },
              ),
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          },
        )
      }}
    >
      <Select
        label={t('finance.shareType')}
        value={share.type}
        options={(['none', 'percent', 'fixed', 'clinic-fixed'] as const).map((item) => ({ value: item, label: t(`finance.shareTypes.${item}`) }))}
        onChange={(event) => setShare({ type: event.target.value as ClinicianShare['type'], value: share.value })}
      />
      {share.type !== 'none' ? (
        <Input
          label={valueLabel}
          type="number"
          min={0}
          max={share.type === 'percent' ? 100 : undefined}
          value={share.value}
          onChange={(event) => setShare({ ...share, value: Number(event.target.value) })}
        />
      ) : null}
      {offersOnline ? <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
        <h3 className="text-sm font-semibold">{t('finance.onlineShareTitle')}</h3>
        <Select
          label={t('finance.shareType')}
          value={online.type}
          options={(['same', 'percent', 'fixed', 'clinic-fixed'] as const).map((item) => ({ value: item, label: item === 'same' ? t('finance.onlineSame') : t(`finance.shareTypes.${item}`) }))}
          onChange={(event) => setOnline({ ...online, type: event.target.value as OnlineShare['type'] })}
        />
        {online.type !== 'same' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={online.type === 'percent' ? t('finance.sharePercent') : online.type === 'clinic-fixed' ? t('finance.shareClinicFixedEgp') : t('finance.shareFixedEgp')}
              type="number"
              min={0}
              max={online.type === 'percent' ? 100 : undefined}
              value={online.value}
              onChange={(event) => setOnline({ ...online, value: Number(event.target.value) })}
            />
          </div>
        ) : null}
      </div> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={!valid || save.isPending || saveOnline.isPending || (online.type === 'percent' && online.value > 100)}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

const isClinician = (member: StaffCut) => ['doctor', 'psychiatrist', 'therapist'].includes(member.role)

/** Each member's fixed cut from every charged session (reception and other staff). */
function StaffCutsForm({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const members = useStaffCuts()
  const save = useSaveStaffCuts()
  const [amounts, setAmounts] = useState<Record<string, number>>({})
  const amountOf = (member: StaffCut) => amounts[member.userId] ?? member.amount
  const [fromOwner, setFromOwner] = useState<Record<string, number>>({})
  const ownerOf = (member: StaffCut) => (isClinician(member) ? 0 : (fromOwner[member.userId] ?? member.ownerAmount ?? 0))
  const list = members.data ?? []
  const total = list.reduce((sum, member) => sum + amountOf(member), 0)
  const ownerTotal = list.reduce((sum, member) => sum + ownerOf(member), 0)
  const valid = list.every((member) => amountOf(member) >= 0 && ownerOf(member) >= 0)

  return (
    <QueryState isLoading={members.isLoading} isError={members.isError} onRetry={() => void members.refetch()}>
      {list.length === 0 ? (
        <p className="text-sm text-slate-500">{t('finance.noMembers')}</p>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (!valid) return
            save.mutate(
              list.map((member) => ({ userId: member.userId, amount: amountOf(member), onlineAmount: 0, ownerAmount: ownerOf(member) })),
              {
                onSuccess: () => {
                  toast.success(t('finance.staffCutsSaved'))
                  onDone()
                },
                onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
              },
            )
          }}
        >
          <div className="space-y-3">
            {list.map((member) => (
              <div key={member.userId} className="grid grid-cols-[1fr_6.5rem] items-end gap-2 sm:gap-3">
                <div className="min-w-0 pb-2">
                  <p className="truncate text-sm font-medium">{member.name}</p>
                  <p className="text-xs text-slate-500">{t(`audit.roles.${member.role}`, { defaultValue: member.role })}</p>
                </div>
                <Input
                  label={t('finance.cutPerSession')}
                  type="number"
                  min={0}
                  value={amountOf(member) || ''}
                  placeholder="0"
                  onChange={(event) => setAmounts({ ...amounts, [member.userId]: Math.max(0, Number(event.target.value)) })}
                />
              </div>
            ))}
          </div>
          <p className="text-sm font-semibold">{t('finance.cutsTotal', { amount: formatMoney(total, i18n.language) })}</p>
          <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
            <h3 className="text-sm font-semibold">{t('finance.fromOwnerSessions')}</h3>
            {list.filter((member) => !isClinician(member)).map((member) => (
              <div key={member.userId} className="grid grid-cols-[1fr_6.5rem] items-end gap-2 sm:gap-3">
                <p className="min-w-0 truncate pb-2 text-sm font-medium">{member.name}</p>
                <Input
                  label={t('finance.cutPerOwnerSession')}
                  type="number"
                  min={0}
                  value={ownerOf(member) || ''}
                  placeholder="0"
                  onChange={(event) => setFromOwner({ ...fromOwner, [member.userId]: Math.max(0, Number(event.target.value)) })}
                />
              </div>
            ))}
            <p className="text-sm font-semibold">{t('finance.cutsOwnerTotal', { amount: formatMoney(ownerTotal, i18n.language) })}</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={!valid || save.isPending}>{t('common.save')}</Button>
          </div>
        </form>
      )}
    </QueryState>
  )
}

export function FinancePage() {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic()
  // The clinic's month and year until one is picked (null), wherever the browser is.
  const clinicToday = clinicTodayIso(clinic.data?.timezone)
  const [chosenMonth, setMonth] = useState<string | null>(null)
  const month = chosenMonth ?? clinicToday.slice(0, 7)
  const [tab, setTab] = useState('profit')
  // Seeing finance is not enough to change expenses or clinicians' pay.
  const canEdit = useCan('finance.edit')
  const [chosenYear, setYear] = useState<number | null>(null)
  const year = chosenYear ?? Number(clinicToday.slice(0, 4))
  const { from, to } = monthRange(month)
  const profit = useProfit(from, to)
  const expenses = useExpenses(from, to)
  const [mode, setMode] = useState<EarningsMode>('all')
  const earnings = useEarnings(from, to, mode)
  const remove = useRecordDelete()
  const [editingExpense, setEditingExpense] = useState<Expense | 'new' | null>(null)
  const [editingShare, setEditingShare] = useState<ClinicianEarnings | null>(null)
  const [editingCuts, setEditingCuts] = useState(false)
  const [downloading, setDownloading] = useState('')
  // Aesthetic clinics keep a sheet per doctor; others have no use for it.
  const showSheets = useAestheticClinic()
  // The month's sessions of one clinician (or all), as a sheet each in one workbook.
  async function downloadSheets(chosen: ClinicianEarnings[], key: string) {
    setDownloading(key)
    try {
      const sessions = await clinicApi.earningSessions(from, to, chosen.length === 1 ? chosen[0].doctorId : undefined)
      const sheets = chosen
        .map((row) => ({ row, items: sessions.filter((item) => item.doctorId === row.doctorId) }))
        .filter(({ items }) => items.length > 0 || chosen.length === 1)
        .map(({ row, items }) => doctorSheet(row.name, items, t, { from, to }))
      if (!sheets.length) return toast.error(t('finance.sheet.empty'))
      downloadXlsx(`${chosen.length === 1 ? chosen[0].name : t('finance.sheet.allName')} ${month}`, sheets)
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorMessage')))
    } finally {
      setDownloading('')
    }
  }
  // The owner (or an admin) adds and removes clinicians and desk staff right here.
  const myRole = useMyClinicRole()
  const canManage = myRole === 'owner' || myRole === 'admin'
  const staffList = useStaff(canManage)
  const doctors = useDoctors()
  const allCuts = useStaffCuts(canEdit || canManage)
  const membershipOf = (userId: string) => staffList.data?.find((member) => member.userId === userId)
  // Everyone already in the clinic is listed, so their pay can be set before their first session.
  const report = earnings.data
  const clinicianRows: ClinicianEarnings[] = !report ? [] : mode !== 'all' ? report.clinicians : [
    ...report.clinicians,
    ...(doctors.data ?? [])
      .filter((doctor) => !doctor.deleted && !report.clinicians.some((row) => row.doctorId === doctor.id))
      .map((doctor) => ({
        doctorId: doctor.id,
        name: fullName(doctor),
        share: { type: 'none' as const, value: 0 },
        onlineShare: { type: 'same' as const, value: 0, valueUsd: 0 },
        isOwner: false,
        sessions: 0,
        onlineSessions: 0,
        unbilledSessions: 0,
        revenue: 0,
        earned: 0,
        staffCuts: 0,
        clinicNet: 0,
        usd: { sessions: 0, onlineSessions: 0, revenue: 0, earned: 0, clinicNet: 0 },
      })),
  ]
  const staffRows: StaffEarnings[] = !report ? [] : mode !== 'all' ? report.staff : [
    ...report.staff,
    ...(allCuts.data ?? [])
      .filter((cut) => !['doctor', 'psychiatrist', 'therapist'].includes(cut.role) && !report.staff.some((row) => row.userId === cut.userId))
      .map((cut) => ({ ...cut, sessions: 0, earned: 0 })),
  ]
  // A removed clinician still shows for the visits they had in the period.
  const isDeleted = (doctorId: string) => Boolean(doctors.data) && !doctors.data?.some((doctor) => doctor.id === doctorId && !doctor.deleted)
  const money = (value: number) => formatMoney(value, i18n.language)
  // A deduction: "-" only when there is something taken off.
  const less = (value: number) => (value > 0 ? `-${money(value)}` : money(0))
  const shareLabel = (share: ClinicianShare) =>
    share.type === 'percent' ? `${formatNumber(share.value, i18n.language)}%` : share.type === 'fixed'
        ? t('finance.perSession', { amount: money(share.value) })
        : share.type === 'clinic-fixed'
          ? t('finance.clinicKeeps', { amount: money(share.value) })
          : t('finance.shareTypes.none')

  const onlineLabel = (share: OnlineShare) =>
    share.type === 'percent'
      ? `${formatNumber(share.value, i18n.language)}%`
      : share.type === 'clinic-fixed'
        ? t('finance.clinicKeeps', { amount: money(share.value) })
        : t('finance.perSession', { amount: money(share.value) })

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('finance.title')}
        actions={
          <>
            <Input label={t('finance.month')} type="month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />
            {canEdit ? <Button onClick={() => setEditingExpense('new')}>{t('finance.addExpense')}</Button> : null}
          </>
        }
      />
      <Tabs
        label={t('finance.title')}
        value={tab}
        onValueChange={setTab}
        tabs={[
          { id: 'profit', label: t('finance.profit') },
          { id: 'income', label: t('finance.incomeTab') },
          { id: 'expenses', label: t('finance.expenses') },
          { id: 'year', label: t('finance.yearTab') },
          { id: 'earnings', label: t('finance.earnings') },
          { id: 'usd', label: t('usdAccounts.title') },
        ]}
      >
        <TabPanel value="profit">
          <QueryState isLoading={profit.isLoading} isError={profit.isError} onRetry={() => void profit.refetch()}>
            {profit.data ? (
              <div className="space-y-6">
                <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard tone="emerald" label={t('finance.income')} value={money(profit.data.income)} />
                  <StatCard tone="sky" label={t('finance.expenses')} value={money(profit.data.expenses)} />
                  <StatCard tone="amber" label={t('finance.split')} value={money(profit.data.clinicianPay + profit.data.staffPay)} />
                  <StatCard tone="violet" label={t('finance.netAfterPay')} value={money(profit.data.netAfterPay)} />
                </div>
                <section className={cn(cardClass, 'p-5')}>
                  <h2 className="mb-3 text-base font-semibold">{t('finance.statement')}</h2>
                  <dl className="max-w-md space-y-2 text-sm">
                    <div className="flex justify-between gap-4"><dt>{t('finance.received')}</dt><dd>{money(profit.data.received)}</dd></div>
                    <div className="flex justify-between gap-4 text-rose-600"><dt>{t('finance.refunded')}</dt><dd>{less(profit.data.refunded)}</dd></div>
                    <div className="flex justify-between gap-4 font-semibold"><dt>{t('finance.income')}</dt><dd>{money(profit.data.income)}</dd></div>
                    {profit.data.expensesByCategory.map((row) => (
                      <div key={row.category} className="flex justify-between gap-4 text-slate-600 dark:text-slate-300">
                        <dt>{t(`finance.categories.${row.category}`)}</dt><dd>{less(row.value)}</dd>
                      </div>
                    ))}
                    <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 font-semibold dark:border-slate-700">
                      <dt>{t('finance.netBeforePay')}</dt>
                      <dd>{money(profit.data.net)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-300">
                      <dt>{t('finance.clinicianPay')}</dt><dd>{less(profit.data.clinicianPay)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-300">
                      <dt>{t('finance.staffPay')}</dt><dd>{less(profit.data.staffPay)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 text-base font-semibold dark:border-slate-700">
                      <dt>{t('finance.netAfterPay')}</dt>
                      <dd className={profit.data.netAfterPay < 0 ? 'text-rose-600' : 'text-emerald-700'}>{money(profit.data.netAfterPay)}</dd>
                    </div>
                  </dl>
                </section>
              </div>
            ) : null}
          </QueryState>
        </TabPanel>
        <TabPanel value="expenses">
          <QueryState isLoading={expenses.isLoading} isError={expenses.isError} onRetry={() => void expenses.refetch()}>
            {(expenses.data ?? []).length === 0 ? (
              <EmptyState title={t('common.emptyTitle')} description={t('finance.noExpenses')} />
            ) : (
              <>
                <DataTable>
                  <THead><tr><Th>{t('common.date')}</Th><Th>{t('finance.category')}</Th><Th>{t('common.description')}</Th><Th>{t('common.method')}</Th><Th>{t('common.amount')}</Th><Th>{t('common.actions')}</Th></tr></THead>
                  <tbody>
                    {(expenses.data ?? []).map((item) => (
                      <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                        <Td>{formatDate(item.paidOn, i18n.language)}</Td>
                        <Td>{t(`finance.categories.${item.category}`)}</Td>
                        <Td>{item.description}</Td>
                        <Td>{t(`methods.${item.method}`)}</Td>
                        <Td>{money(item.amount)}</Td>
                        <Td>{canEdit ? <RecordActions onEdit={() => setEditingExpense(item)} onDelete={() => remove(`/finance/expenses/${item.id}`)} /> : null}</Td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
                <MobileCards>
                  {(expenses.data ?? []).map((item) => (
                    <RecordCard
                      key={item.id}
                      title={item.description}
                      meta={<p>{formatDate(item.paidOn, i18n.language)} · {t(`finance.categories.${item.category}`)} · {money(item.amount)}</p>}
                      action={canEdit ? <RecordActions onEdit={() => setEditingExpense(item)} onDelete={() => remove(`/finance/expenses/${item.id}`)} /> : undefined}
                    />
                  ))}
                </MobileCards>
              </>
            )}
          </QueryState>
        </TabPanel>
        <TabPanel value="income">
          <IncomeList from={from} to={to} />
        </TabPanel>
        <TabPanel value="year">
          <YearView
            year={year}
            onYear={setYear}
            onMonth={(value) => {
              setMonth(value)
              setTab('profit')
            }}
          />
        </TabPanel>
        <TabPanel value="earnings">
          <QueryState isLoading={earnings.isLoading} isError={earnings.isError} onRetry={() => void earnings.refetch()}>
            {earnings.data ? (
              <div className="space-y-6">
                <div className="flex flex-wrap gap-2" role="group" aria-label={t('finance.modeFilter')}>
                  {(['all', 'online', 'in-person'] as const).map((item) => (
                    <Button key={item} variant={mode === item ? 'primary' : 'secondary'} aria-pressed={mode === item} onClick={() => setMode(item)}>
                      {t(`finance.modes.${item}`)}
                    </Button>
                  ))}
                </div>
                <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard tone="emerald" label={t('finance.sessionRevenue')} value={money(earnings.data.totalRevenue)} />
                  <StatCard tone="sky" label={t('finance.totalEarned')} value={money(earnings.data.totalEarned)} />
                  <StatCard tone="amber" label={t('finance.totalStaff')} value={money(earnings.data.totalStaff)} />
                  <StatCard tone="violet" label={t('finance.clinicNetTotal')} value={money(earnings.data.clinicNet)} />
                </div>
                {clinicianRows.length === 0 ? (
                  <EmptyState title={t('common.emptyTitle')} description={t('finance.noEarnings')} />
                ) : (
                  <section className="space-y-3">
                    {showSheets ? (
                      <div className="flex justify-end">
                        <Button variant="secondary" disabled={downloading !== ''} onClick={() => void downloadSheets(clinicianRows, 'all')}>{t('finance.sheet.downloadAll')}</Button>
                      </div>
                    ) : null}
                    <DataTable>
                      <THead>
                        <tr>
                          <Th>{t('finance.clinician')}</Th><Th>{t('finance.share')}</Th><Th>{t('finance.sessions')}</Th><Th>{t('finance.sessionRevenue')}</Th>
                          <Th>{t('finance.earned')}</Th><Th>{t('finance.staffCutsCol')}</Th><Th>{t('finance.clinicNet')}</Th><Th>{t('common.actions')}</Th>
                        </tr>
                      </THead>
                      <tbody>
                        {clinicianRows.map((row) => (
                          <tr key={row.doctorId} className={cn('border-b border-slate-100 last:border-0 dark:border-slate-800', row.isOwner && 'bg-teal-50/60 dark:bg-teal-950/30')}>
                            <Td className="font-medium">
                              {row.name}
                              {row.isOwner ? <span className="ms-2 rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-800 dark:bg-teal-900 dark:text-teal-200">{t('finance.you')}</span> : null}
                              {isDeleted(row.doctorId) ? <span className="ms-2 rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-800 dark:bg-rose-950 dark:text-rose-200">{t('finance.deletedTag')}</span> : null}
                            </Td>
                            <Td>
                              {row.isOwner ? '—' : shareLabel(row.share)}
                              {!row.isOwner && row.onlineShare.type !== 'same' ? <span className="block text-xs text-slate-500">{t('finance.onlinePrefix')}: {onlineLabel(row.onlineShare)}</span> : null}
                            </Td>
                            <Td>
                              {formatNumber(row.sessions - row.usd.sessions, i18n.language)}
                              {mode === 'all' && row.onlineSessions - row.usd.onlineSessions > 0 ? <span className="block text-xs text-slate-500">{t('finance.onlineCount', { count: row.onlineSessions - row.usd.onlineSessions })}</span> : null}
                              {row.unbilledSessions > 0 ? <span className="block text-xs text-amber-700">{t('finance.unbilled', { count: row.unbilledSessions })}</span> : null}
                              {(row.unpaidSessions ?? 0) > 0 ? <span className="block text-xs text-amber-700">{t('finance.unpaidSessions', { count: row.unpaidSessions })}</span> : null}
                            </Td>
                            <Td>{money(row.revenue)}</Td>
                            <Td>
                              {money(row.earned)}
                              {(row.expectedEarned ?? 0) > row.earned ? <span className="block text-xs text-amber-700">{t('finance.expectedShare', { amount: money(row.expectedEarned ?? 0) })}</span> : null}
                              {(row.dueLater ?? 0) > 0 ? <span className="block text-xs text-sky-700 dark:text-sky-300">{t('finance.dueLater', { amount: money(row.dueLater ?? 0) })}</span> : null}
                            </Td>
                            <Td>{money(row.staffCuts)}</Td>
                            <Td className={cn('font-semibold', row.clinicNet < 0 ? 'text-rose-600' : 'text-emerald-700')}>
                              {money(row.clinicNet)}
                            </Td>
                            <Td>
                              <div className="flex items-center gap-1">
                                {showSheets && row.sessions > 0 ? <Button variant="ghost" disabled={downloading !== ''} onClick={() => void downloadSheets([row], row.doctorId)}>{t('finance.sheet.download')}</Button> : null}
                                {canEdit && !row.isOwner ? <Button variant="ghost" onClick={() => setEditingShare(row)}>{t('finance.editShare')}</Button> : null}
                                {canManage && !row.isOwner && doctors.data?.some((doctor) => doctor.id === row.doctorId && !doctor.deleted) ? <RecordActions onDelete={() => remove(`/doctors/${row.doctorId}`)} /> : null}
                              </div>
                            </Td>
                          </tr>
                        ))}
                      </tbody>
                    </DataTable>
                    <MobileCards>
                      {clinicianRows.map((row) => (
                        <RecordCard
                          key={row.doctorId}
                          title={row.isOwner ? `${row.name} · ${t('finance.you')}` : isDeleted(row.doctorId) ? `${row.name} · ${t('finance.deletedTag')}` : row.name}
                          meta={
                            <>
                              <p>{row.isOwner ? '' : `${shareLabel(row.share)} · `}{t('finance.sessionsCount', { count: row.sessions - row.usd.sessions })} · {money(row.revenue)}</p>
                              <p>{t('finance.earned')}: {money(row.earned)} · {t('finance.staffCutsCol')}: {money(row.staffCuts)}</p>
                              <p className="font-semibold text-emerald-700">{t('finance.clinicNet')}: {money(row.clinicNet)}</p>
                            </>
                          }
                          action={(showSheets && row.sessions > 0) || (!row.isOwner && (canEdit || canManage)) ? (
                            <div className="flex items-center gap-1">
                              {showSheets && row.sessions > 0 ? <Button variant="ghost" disabled={downloading !== ''} onClick={() => void downloadSheets([row], row.doctorId)}>{t('finance.sheet.download')}</Button> : null}
                              {canEdit && !row.isOwner ? <Button variant="ghost" onClick={() => setEditingShare(row)}>{t('finance.editShare')}</Button> : null}
                              {canManage && !row.isOwner && doctors.data?.some((doctor) => doctor.id === row.doctorId && !doctor.deleted) ? <RecordActions onDelete={() => remove(`/doctors/${row.doctorId}`)} /> : null}
                            </div>
                          ) : undefined}
                        />
                      ))}
                    </MobileCards>
                  </section>
                )}
                <section className={cn(cardClass, 'space-y-3 p-5')}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold">{t('finance.staffTitle')}</h2>
                    <div className="flex flex-wrap gap-2">
                      {canEdit ? <Button variant="secondary" onClick={() => setEditingCuts(true)}>{t('finance.editStaffCuts')}</Button> : null}
                    </div>
                  </div>
                  {staffRows.length === 0 ? (
                    <p className="text-sm text-slate-500">{t('finance.noStaffCuts')}</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                      {staffRows.map((row) => (
                        <li key={row.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                          <span>
                            <span className="font-medium">{row.name}</span>
                            <span className="ms-2 text-xs text-slate-500">
                              {t(`audit.roles.${row.role}`, { defaultValue: row.role })}
                              {row.amount > 0 ? ` · ${t('finance.perSession', { amount: money(row.amount) })}` : ''}
                              {row.onlineAmount > 0 && row.onlineAmount !== row.amount ? ` · ${t('finance.perOnlineSession', { amount: money(row.onlineAmount) })}` : ''}
                            </span>
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="text-xs text-slate-500">{t('finance.sessionsCount', { count: row.sessions })}</span>
                            <span className="font-semibold">{money(row.earned)}</span>
                            {canManage && row.role !== 'owner' && membershipOf(row.userId) ? (
                              <RecordActions onDelete={() => remove(`/staff/${membershipOf(row.userId)?.id}`)} />
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            ) : null}
          </QueryState>
        </TabPanel>
        <TabPanel value="usd">
          <UsdAccounts from={from} to={to} />
        </TabPanel>
      </Tabs>
      <Modal open={editingExpense !== null} title={editingExpense === 'new' ? t('finance.addExpense') : t('finance.editExpense')} onClose={() => setEditingExpense(null)}>
        {editingExpense !== null ? (
          <ExpenseForm
            key={editingExpense === 'new' ? 'new' : editingExpense.id}
            expense={editingExpense === 'new' ? undefined : editingExpense}
            onDone={() => setEditingExpense(null)}
          />
        ) : null}
      </Modal>
      <Modal open={Boolean(editingShare)} title={editingShare ? t('finance.shareTitle', { name: editingShare.name }) : ''} onClose={() => setEditingShare(null)}>
        {editingShare ? <ShareForm key={editingShare.doctorId} row={editingShare} onDone={() => setEditingShare(null)} /> : null}
      </Modal>
      <Modal open={editingCuts} title={t('finance.staffCutsTitle')} onClose={() => setEditingCuts(false)}>
        {editingCuts ? <StaffCutsForm onDone={() => setEditingCuts(false)} /> : null}
      </Modal>
    </div>
  )
}
