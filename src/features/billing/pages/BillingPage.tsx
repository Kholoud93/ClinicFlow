import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { z } from 'zod'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { Pagination } from '../../../components/shared/Pagination.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { TrendChart } from '../../../components/shared/TrendChart.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { TabPanel, Tabs } from '../../../components/ui/Tabs.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useCan, useCanDelete, useDashboard, useMyClinicRole, useInvoices, usePatientBalance, usePatients, usePayments, useSaveInvoice, useSavePayment, useServices } from '../../../hooks/use-clinic.ts'
import { usePagedItems } from '../../../hooks/use-paged-items.ts'
import { paymentSources, type Invoice, type InvoiceFormValues, type PaymentFormValues } from '../../../types/billing.types.ts'
import type { Currency } from '../../../types/catalog.types.ts'
import { contentText } from '../../../utils/content.ts'
import { todayIso, formatDate, formatMoney } from '../../../utils/formatDate.ts'
import { fieldError } from '../../../utils/forms.ts'
import { invoiceBalance, invoiceStatus, invoiceSubtotal, invoiceTotal } from '../../../utils/invoice.ts'
import { findName, fullName } from '../../../utils/people.ts'
import { specialDiscountAmount, useSpecialDiscountLabel } from '../../patients/utils/special-discount.ts'
import { UnbilledSessions } from '../components/UnbilledSessions.tsx'
import { matchesSearch } from '../../../utils/search-text.ts'

const invoiceSchema = z.object({
  patientId: z.string().min(1, 'required'),
  issuedOn: z.string().min(1, 'required'),
  dueOn: z.string().min(1, 'required'),
  items: z.array(z.object({
    descriptionKey: z.string(),
    description: z.string().min(1, 'required'),
    quantity: z.number().min(1, 'required'),
    // As the server allows: a free package or a price per pulse under one pound.
    unitPrice: z.number().min(0, 'required'),
  })).min(1, 'items'),
  discount: z.number().min(0, 'required'),
}).refine((values) => values.discount <= values.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0), {
  message: 'discountTooHigh',
  path: ['discount'],
})

const paymentSchema = z.object({
  invoiceId: z.string().min(1, 'required'),
  amount: z.number().positive('required'),
  method: z.enum(paymentSources),
  paidOn: z.string().min(1, 'required'),
})

export function InvoiceForm({ invoice, onDone }: { invoice?: Invoice; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const patients = usePatients()
  const services = useServices()
  const save = useSaveInvoice()
  const [serviceId, setServiceId] = useState('')
  // The invoice's currency: the first service line sets it on a new invoice.
  const [currency, setCurrency] = useState<Currency>(invoice?.currency ?? 'EGP')
  const form = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      patientId: invoice?.patientId ?? '',
      issuedOn: invoice?.issuedOn ?? todayIso(),
      dueOn: invoice?.dueOn ?? todayIso(),
      items: invoice?.items ?? [],
      discount: invoice?.discount ?? 0,
    },
  })
  const lines = useFieldArray({ control: form.control, name: 'items' })
  const watchedItems = useWatch({ control: form.control, name: 'items' }) ?? []
  const watchedDiscount = useWatch({ control: form.control, name: 'discount' }) || 0
  const subtotal = invoiceSubtotal({ items: watchedItems })
  const watchedPatient = useWatch({ control: form.control, name: 'patientId' })
  const special = (patients.data ?? []).find((item) => item.id === watchedPatient)?.specialDiscount
  const discountLabel = useSpecialDiscountLabel()
  // Only the owner gives discounts; anyone else sees the patient's standing one, applied for them.
  const myRole = useMyClinicRole()
  const canDiscount = myRole === 'owner' || myRole === 'admin'
  const standing = specialDiscountAmount(special, subtotal)
  const { setValue } = form
  useEffect(() => {
    if (!canDiscount && !invoice) setValue('discount', standing)
  }, [canDiscount, invoice, standing, setValue])

  function removeLine(index: number) {
    lines.remove(index)
    // A new invoice left with no lines is in pounds again, until a service line says otherwise.
    if (!invoice && lines.fields.length <= 1) setCurrency('EGP')
  }

  function addLine() {
    const service = services.data?.find((item) => item.id === serviceId)
    if (service) {
      const serviceCurrency = service.currency ?? 'EGP'
      if (serviceCurrency !== currency) {
        // One invoice is in one currency: a dollar service starts its own invoice.
        if (lines.fields.length > 0 || invoice) {
          toast.error(t('billing.mixedCurrency'))
          return
        }
        setCurrency(serviceCurrency)
      }
      lines.append({
        descriptionKey: service.nameKey,
        description: contentText(t, service.nameKey, service.name),
        quantity: 1,
        // A service charged by the pulse: its price per pulse, the quantity being the pulses.
        unitPrice: service.pricePerPulse > 0 ? service.pricePerPulse : service.price,
      })
      setServiceId('')
      return
    }
    lines.append({
      descriptionKey: '',
      description: '',
      quantity: 1,
      unitPrice: 1,
    })
  }

  return (
    <form className="space-y-4" onSubmit={form.handleSubmit((values) => save.mutate({ values: { ...values, currency }, id: invoice?.id, canDiscount }, { onSuccess: () => { toast.success(t('billing.savedInvoice')); onDone() }, onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) }))} noValidate>
      <Select label={t('common.patient')} searchable disabled={Boolean(invoice)} options={[{ value: '', label: t('common.select') }, ...(patients.data ?? []).filter((patient) => !patient.deleted || patient.id === invoice?.patientId).map((patient) => ({ value: patient.id, label: fullName(patient) }))]} required {...form.register('patientId')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t('billing.issued')} type="date" disabled={Boolean(invoice)} required {...form.register('issuedOn')} />
        <Input label={t('common.due')} type="date" required {...form.register('dueOn')} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Select label={t('common.service')} value={serviceId} options={[{ value: '', label: t('common.select') }, ...(services.data ?? []).filter((service) => !service.deleted).map((service) => ({ value: service.id, label: contentText(t, service.nameKey, service.name) }))]} onChange={(event) => setServiceId(event.target.value)} />
        </div>
        <Button variant="secondary" onClick={addLine}>{t('billing.addLine')}</Button>
      </div>
      {form.formState.errors.items ? <p className="text-xs text-rose-600">{fieldError(t, form.formState.errors.items.message ?? 'items')}</p> : null}
      <ul className="space-y-2">
        {lines.fields.map((line, index) => (
          <li key={line.id} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_90px_120px_auto] dark:border-slate-700">
            <Input label={t('common.description')} required {...form.register(`items.${index}.description`)} />
            <Input label={t('billing.quantity')} type="number" min={1} required {...form.register(`items.${index}.quantity`, { valueAsNumber: true })} />
            <Input label={t('billing.unitPrice')} type="number" min={0} step="any" required {...form.register(`items.${index}.unitPrice`, { valueAsNumber: true })} />
            <Button variant="ghost" onClick={() => removeLine(index)}>{t('billing.remove')}</Button>
          </li>
        ))}
      </ul>
      {special?.kind && !invoice ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-300 bg-violet-50 px-3 py-2 text-sm text-violet-900 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-200">
          <span>
            {t('patients.specialDiscount.invoiceNotice', { label: discountLabel(special) })}
            {special.note ? <span className="block text-xs opacity-80">{special.note}</span> : null}
          </span>
          {canDiscount && special.value > 0 ? (
            <Button
              variant="secondary"
              disabled={subtotal <= 0}
              onClick={() => form.setValue('discount', standing, { shouldValidate: true })}
            >
              {t('patients.specialDiscount.apply')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Input
          label={t('billing.discount')}
          type="number"
          min={0}
          disabled={!canDiscount}
          hint={canDiscount ? t('billing.discountHint') : undefined}
          error={fieldError(t, form.formState.errors.discount?.message)}
          {...form.register('discount', { valueAsNumber: true })}
        />
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t('billing.totalAfterDiscount')}: <strong>{formatMoney(Math.max(subtotal - (Number.isFinite(watchedDiscount) ? watchedDiscount : 0), 0), i18n.language, currency)}</strong>
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

type PaymentFormProps = { onDone: () => void; onCreateInvoice?: () => void; invoiceId?: string }

/** Records a payment; opened from an invoice, that invoice and what is left on it come filled in. */
export function PaymentForm(props: PaymentFormProps) {
  const invoices = useInvoices()
  const payments = usePayments()
  // The form starts from the loaded invoices, so the given one can be filled in.
  return (
    <QueryState isLoading={invoices.isLoading || payments.isLoading} isError={invoices.isError || payments.isError} onRetry={() => { void invoices.refetch(); void payments.refetch() }}>
      <PaymentFields {...props} />
    </QueryState>
  )
}

function PaymentFields({ onDone, onCreateInvoice, invoiceId = '' }: PaymentFormProps) {
  const { t, i18n } = useTranslation()
  const invoices = useInvoices()
  const payments = usePayments()
  const patients = usePatients()
  const save = useSavePayment()
  const openInvoices = (invoices.data ?? []).filter((invoice) => invoiceBalance(invoice, payments.data ?? []) > 0)
  const given = openInvoices.find((invoice) => invoice.id === invoiceId)
  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { invoiceId: given?.id ?? '', amount: given ? invoiceBalance(given, payments.data ?? []) : 0, method: 'cash', paidOn: todayIso() },
  })
  const selectedInvoiceId = useWatch({ control: form.control, name: 'invoiceId' })
  const selectedInvoice = openInvoices.find((invoice) => invoice.id === selectedInvoiceId)
  const selectedBalance = selectedInvoice ? invoiceBalance(selectedInvoice, payments.data ?? []) : 0
  const method = useWatch({ control: form.control, name: 'method' })
  const credit = usePatientBalance(selectedInvoice?.patientId, method === 'balance')
  // Paying from the balance: the amount starts at what the balance can cover.
  const available = method === 'balance' ? credit.data?.balance : undefined
  useEffect(() => {
    if (available === undefined) return
    const amount = form.getValues('amount')
    if (available >= 0 && amount > available) form.setValue('amount', Math.max(0, Math.round(available * 100) / 100), { shouldValidate: true })
  }, [available, form])

  if (openInvoices.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState title={t('billing.noOpenInvoices')} description={t('billing.noOpenInvoicesHint')} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
          {onCreateInvoice ? <Button onClick={onCreateInvoice}>{t('billing.addInvoice')}</Button> : null}
        </div>
      </div>
    )
  }

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) => save.mutate(values, {
        onSuccess: () => { toast.success(t('billing.savedPayment')); onDone() },
        onError: (error) => toast.error(getApiErrorMessage(error, values.method === 'balance' ? t('balance.notEnough') : t('billing.overpaid'))),
      }))}
      noValidate
    >
      <Select
        label={t('billing.number')}
        searchable
        options={[
          { value: '', label: t('common.select') },
          ...openInvoices.map((invoice) => ({
            value: invoice.id,
            label: `${invoice.number} · ${findName(patients.data, invoice.patientId)} · ${formatMoney(invoiceBalance(invoice, payments.data ?? []), i18n.language, invoice.currency)}`,
          })),
        ]}
        error={fieldError(t, form.formState.errors.invoiceId?.message)}
        required {...form.register('invoiceId', {
          onChange: (event) => {
            const invoice = openInvoices.find((item) => item.id === event.target.value)
            if (invoice) {
              form.setValue('amount', invoiceBalance(invoice, payments.data ?? []), { shouldValidate: true })
            }
          },
        })}
      />
      <Input
        label={t('common.amount')}
        type="number"
        min={1}
        max={selectedBalance || undefined}
        error={fieldError(t, form.formState.errors.amount?.message)}
        required {...form.register('amount', { valueAsNumber: true })}
      />
      {/* The balance is kept in pounds, so a dollar invoice is paid directly. */}
      <Select label={t('common.method')} options={paymentSources.filter((item) => item !== 'balance' || selectedInvoice?.currency !== 'USD').map((item) => ({ value: item, label: t(`methods.${item}`) }))} {...form.register('method')} />
      {method === 'balance' && selectedInvoice && credit.data ? (
        <p className={credit.data.balance > 0 ? 'text-sm text-slate-600 dark:text-slate-300' : 'text-sm text-rose-600'}>
          {t('balance.available', { amount: formatMoney(credit.data.balance, i18n.language) })}
        </p>
      ) : null}
      <Input label={t('common.date')} type="date" required {...form.register('paidOn')} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

export function BillingPage() {
  const { t, i18n } = useTranslation()
  const invoices = useInvoices()
  const payments = usePayments()
  const patients = usePatients()
  const [tab, setTab] = useState('invoices')
  const [search, setSearch] = useState('')
  const [creatingInvoice, setCreatingInvoice] = useState(false)
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null)
  const [creatingPayment, setCreatingPayment] = useState(false)
  const remove = useRecordDelete()
  const canDelete = useCanDelete('billing')
  const canEdit = useCan('billing.edit')
  const filteredInvoices = (invoices.data ?? []).filter((invoice) => {
    const label = `${invoice.number} ${findName(patients.data, invoice.patientId)}`.toLowerCase()
    return matchesSearch(label, search)
  })
  const page = usePagedItems(filteredInvoices, search)
  // Revenue over the last months (only for those who see the clinic's finances).
  const revenueTrend = useDashboard().data?.revenueTrend

  return (
    <QueryState isLoading={invoices.isLoading || payments.isLoading || patients.isLoading} isError={invoices.isError || payments.isError} onRetry={() => void invoices.refetch()}>
      <PageHeader
        title={t('billing.title')}
        description={t('billing.description')}
        actions={canEdit ? (
          <>
            <Button variant="secondary" onClick={() => setCreatingPayment(true)}>{t('billing.addPayment')}</Button>
            <Button onClick={() => setCreatingInvoice(true)}>{t('billing.addInvoice')}</Button>
          </>
        ) : undefined}
      />
      {revenueTrend ? (
        <section className={cn(cardClass, 'depth-panel mb-6 p-5')}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{t('dashboard.revenueChart')}</h2>
          <p className="mb-3 text-sm text-slate-500">{t('dashboard.revenueChartHint')}</p>
          <TrendChart data={revenueTrend} language={i18n.language} kind="month" variant="bar" />
        </section>
      ) : null}
      <Tabs
        label={t('billing.title')}
        value={tab}
        onValueChange={setTab}
        tabs={[
          { id: 'invoices', label: t('billing.invoices') },
          { id: 'unbilled', label: t('billing.unbilled') },
          { id: 'payments', label: t('billing.payments') },
        ]}
      >
        <TabPanel value="invoices">
          <div className="mb-4 max-w-md"><SearchInput label={t('billing.search')} value={search} onChange={setSearch} /></div>
          {filteredInvoices.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('billing.emptyInvoices')} /> : (
            <>
              <DataTable>
                <THead><tr><Th>{t('billing.number')}</Th><Th>{t('common.patient')}</Th><Th>{t('billing.issued')}</Th><Th>{t('common.total')}</Th><Th>{t('common.balance')}</Th><Th>{t('common.status')}</Th><Th>{t('common.actions')}</Th></tr></THead>
                <tbody>
                  {page.items.map((invoice) => (
                    <tr key={invoice.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                      <Td className="font-medium">{invoice.number}</Td>
                      <Td>{findName(patients.data, invoice.patientId)}</Td>
                      <Td>{formatDate(invoice.issuedOn, i18n.language)}</Td>
                      <Td>{formatMoney(invoiceTotal(invoice), i18n.language, invoice.currency)}</Td>
                      <Td>{formatMoney(invoiceBalance(invoice, payments.data ?? []), i18n.language, invoice.currency)}</Td>
                      <Td><StatusBadge status={invoiceStatus(invoice, payments.data ?? [])} /></Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <Link className="text-sm font-medium text-teal-700" to={`/app/billing/${invoice.id}`}>{t('common.view')}</Link>
                          {invoice.voided ? null : <RecordActions onEdit={canEdit ? () => setEditingInvoice(invoice) : undefined} onDelete={canDelete ? () => remove(`/invoices/${invoice.id}`) : undefined} />}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <MobileCards>
                {page.items.map((invoice) => (
                  <RecordCard key={invoice.id} title={invoice.number} meta={<p>{findName(patients.data, invoice.patientId)}</p>} action={<div className="flex flex-col items-end gap-2"><Link className="text-sm font-medium text-teal-700" to={`/app/billing/${invoice.id}`}>{t('common.view')}</Link>{invoice.voided ? null : <RecordActions onEdit={canEdit ? () => setEditingInvoice(invoice) : undefined} onDelete={canDelete ? () => remove(`/invoices/${invoice.id}`) : undefined} />}</div>} />
                ))}
              </MobileCards>
              <Pagination page={page.page} pages={page.pages} onPage={page.setPage} />
            </>
          )}
        </TabPanel>
        <TabPanel value="unbilled">
          <UnbilledSessions />
        </TabPanel>
        <TabPanel value="payments">
          {(payments.data ?? []).length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('billing.emptyPayments')} /> : (
            <DataTable>
              <THead><tr><Th>{t('common.date')}</Th><Th>{t('billing.number')}</Th><Th>{t('common.method')}</Th><Th>{t('common.amount')}</Th><Th>{t('common.actions')}</Th></tr></THead>
              <tbody>
                {(payments.data ?? []).map((payment) => {
                  const invoice = invoices.data?.find((item) => item.id === payment.invoiceId)
                  return (
                    <tr key={payment.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                      <Td>{formatDate(payment.paidOn, i18n.language)}</Td>
                      <Td>{invoice?.number}</Td>
                      <Td>
                        {t(`methods.${payment.method}`)}
                        {payment.kind === 'refund' ? <span className="ms-2 text-xs font-medium text-rose-600">{t('billing.refund')}</span> : null}
                      </Td>
                      <Td className={payment.kind === 'refund' ? 'text-rose-600' : undefined}>
                        {formatMoney(payment.kind === 'refund' ? -payment.amount : payment.amount, i18n.language, payment.currency)}
                      </Td>
                      <Td>{canDelete ? <RecordActions onDelete={() => remove(`/payments/${payment.id}`)} /> : null}</Td>
                    </tr>
                  )
                })}
              </tbody>
            </DataTable>
          )}
        </TabPanel>
      </Tabs>
      <Modal wide open={creatingInvoice || Boolean(editingInvoice)} title={editingInvoice ? t('common.edit') : t('billing.addInvoice')} onClose={() => { setCreatingInvoice(false); setEditingInvoice(null) }}>
        {creatingInvoice || editingInvoice ? <InvoiceForm key={editingInvoice?.id ?? 'new'} invoice={editingInvoice ?? undefined} onDone={() => { setCreatingInvoice(false); setEditingInvoice(null) }} /> : null}
      </Modal>
      <Modal open={creatingPayment} title={t('billing.addPayment')} onClose={() => setCreatingPayment(false)}>
        {creatingPayment ? (
          <PaymentForm
            onDone={() => setCreatingPayment(false)}
            onCreateInvoice={() => {
              setCreatingPayment(false)
              setCreatingInvoice(true)
            }}
          />
        ) : null}
      </Modal>
    </QueryState>
  )
}
