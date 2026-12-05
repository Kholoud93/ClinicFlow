import { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { useEarnings, useExpenses, useProfit, useSaveExpense, useSaveShare } from '../../../hooks/use-clinic.ts'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import {
  expenseCategories,
  paymentMethods,
  type ClinicianEarnings,
  type ClinicianShare,
  type Expense,
  type ExpenseFormValues,
} from '../../../types/billing.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney, formatNumber, todayIso } from '../../../utils/formatDate.ts'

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

function ShareForm({ row, onDone }: { row: ClinicianEarnings; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveShare()
  const [share, setShare] = useState<ClinicianShare>(row.share)
  const valid = share.type === 'none' || (share.value >= 0 && (share.type !== 'percent' || share.value <= 100))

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
            onSuccess: () => {
              toast.success(t('finance.shareSaved'))
              onDone()
            },
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          },
        )
      }}
    >
      <Select
        label={t('finance.shareType')}
        value={share.type}
        options={(['none', 'percent', 'fixed'] as const).map((item) => ({ value: item, label: t(`finance.shareTypes.${item}`) }))}
        onChange={(event) => setShare({ type: event.target.value as ClinicianShare['type'], value: share.value })}
      />
      {share.type !== 'none' ? (
        <Input
          label={share.type === 'percent' ? t('finance.sharePercent') : t('finance.shareFixed')}
          type="number"
          min={0}
          max={share.type === 'percent' ? 100 : undefined}
          value={share.value}
          onChange={(event) => setShare({ ...share, value: Number(event.target.value) })}
        />
      ) : null}
      <p className="text-xs text-slate-500">{t('finance.shareHint')}</p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={!valid || save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

export function FinancePage() {
  const { t, i18n } = useTranslation()
  const [month, setMonth] = useState(todayIso().slice(0, 7))
  const [tab, setTab] = useState('profit')
  const { from, to } = monthRange(month)
  const profit = useProfit(from, to)
  const expenses = useExpenses(from, to)
  const earnings = useEarnings(from, to)
  const remove = useRecordDelete()
  const [editingExpense, setEditingExpense] = useState<Expense | 'new' | null>(null)
  const [editingShare, setEditingShare] = useState<ClinicianEarnings | null>(null)
  const money = (value: number) => formatMoney(value, i18n.language)
  const shareLabel = (share: ClinicianShare) =>
    share.type === 'percent' ? `${formatNumber(share.value, i18n.language)}%` : share.type === 'fixed' ? t('finance.perSession', { amount: money(share.value) }) : t('finance.shareTypes.none')

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('finance.title')}
        description={t('finance.description')}
        actions={
          <>
            <Input label={t('finance.month')} type="month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />
            <Button onClick={() => setEditingExpense('new')}>{t('finance.addExpense')}</Button>
          </>
        }
      />
      <Tabs
        label={t('finance.title')}
        value={tab}
        onValueChange={setTab}
        tabs={[
          { id: 'profit', label: t('finance.profit') },
          { id: 'expenses', label: t('finance.expenses') },
          { id: 'earnings', label: t('finance.earnings') },
        ]}
      >
        <TabPanel value="profit">
          <QueryState isLoading={profit.isLoading} isError={profit.isError} onRetry={() => void profit.refetch()}>
            {profit.data ? (
              <div className="space-y-6">
                <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard tone="emerald" label={t('finance.received')} value={money(profit.data.received)} />
                  <StatCard tone="amber" label={t('finance.refunded')} value={money(profit.data.refunded)} />
                  <StatCard tone="sky" label={t('finance.expenses')} value={money(profit.data.expenses)} />
                  <StatCard tone="violet" label={t('finance.net')} value={money(profit.data.net)} />
                </div>
                <section className={cn(cardClass, 'p-5')}>
                  <h2 className="mb-3 text-base font-semibold">{t('finance.statement')}</h2>
                  <dl className="max-w-md space-y-2 text-sm">
                    <div className="flex justify-between gap-4"><dt>{t('finance.received')}</dt><dd>{money(profit.data.received)}</dd></div>
                    <div className="flex justify-between gap-4 text-rose-600"><dt>{t('finance.refunded')}</dt><dd>-{money(profit.data.refunded)}</dd></div>
                    <div className="flex justify-between gap-4 font-semibold"><dt>{t('finance.income')}</dt><dd>{money(profit.data.income)}</dd></div>
                    {profit.data.expensesByCategory.map((row) => (
                      <div key={row.category} className="flex justify-between gap-4 text-slate-600 dark:text-slate-300">
                        <dt>{t(`finance.categories.${row.category}`)}</dt><dd>-{money(row.value)}</dd>
                      </div>
                    ))}
                    <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 text-base font-semibold dark:border-slate-700">
                      <dt>{t('finance.net')}</dt>
                      <dd className={profit.data.net < 0 ? 'text-rose-600' : 'text-emerald-700'}>{money(profit.data.net)}</dd>
                    </div>
                  </dl>
                  <p className="mt-4 text-xs text-slate-500">{t('finance.netHint')}</p>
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
                        <Td><RecordActions onEdit={() => setEditingExpense(item)} onDelete={() => remove(`/finance/expenses/${item.id}`)} /></Td>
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
                      action={<RecordActions onEdit={() => setEditingExpense(item)} onDelete={() => remove(`/finance/expenses/${item.id}`)} />}
                    />
                  ))}
                </MobileCards>
              </>
            )}
          </QueryState>
        </TabPanel>
        <TabPanel value="earnings">
          <QueryState isLoading={earnings.isLoading} isError={earnings.isError} onRetry={() => void earnings.refetch()}>
            {(earnings.data?.clinicians ?? []).length === 0 ? (
              <EmptyState title={t('common.emptyTitle')} description={t('finance.noEarnings')} />
            ) : (
              <div className="space-y-4">
                <DataTable>
                  <THead><tr><Th>{t('finance.clinician')}</Th><Th>{t('finance.share')}</Th><Th>{t('finance.sessions')}</Th><Th>{t('finance.sessionRevenue')}</Th><Th>{t('finance.earned')}</Th><Th>{t('common.actions')}</Th></tr></THead>
                  <tbody>
                    {(earnings.data?.clinicians ?? []).map((row) => (
                      <tr key={row.doctorId} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                        <Td className="font-medium">{row.name}</Td>
                        <Td>{shareLabel(row.share)}</Td>
                        <Td>
                          {formatNumber(row.sessions, i18n.language)}
                          {row.unbilledSessions > 0 ? <span className="ms-2 text-xs text-amber-700">{t('finance.unbilled', { count: row.unbilledSessions })}</span> : null}
                        </Td>
                        <Td>{money(row.revenue)}</Td>
                        <Td className="font-semibold">{money(row.earned)}</Td>
                        <Td><Button variant="ghost" onClick={() => setEditingShare(row)}>{t('finance.editShare')}</Button></Td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
                <MobileCards>
                  {(earnings.data?.clinicians ?? []).map((row) => (
                    <RecordCard
                      key={row.doctorId}
                      title={row.name}
                      meta={<p>{shareLabel(row.share)} · {t('finance.sessionsCount', { count: row.sessions })} · {money(row.earned)}</p>}
                      action={<Button variant="ghost" onClick={() => setEditingShare(row)}>{t('finance.editShare')}</Button>}
                    />
                  ))}
                </MobileCards>
                <p className="text-sm font-semibold">{t('finance.totalEarned')}: {money(earnings.data?.totalEarned ?? 0)}</p>
                <p className="text-xs text-slate-500">{t('finance.earningsHint')}</p>
              </div>
            )}
          </QueryState>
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
    </div>
  )
}
