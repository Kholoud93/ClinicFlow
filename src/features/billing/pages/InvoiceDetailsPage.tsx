import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { DeleteIconButton } from '../../../components/shared/RowActions.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { DataTable, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useInvoice, usePatients, usePayments } from '../../../hooks/use-clinic.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney } from '../../../utils/formatDate.ts'
import { invoiceBalance, invoiceStatus, invoiceTotal } from '../../../utils/invoice.ts'
import { findName } from '../../../utils/people.ts'

export function InvoiceDetailsPage() {
  const { t, i18n } = useTranslation()
  const { invoiceId = '' } = useParams()
  const navigate = useNavigate()
  const invoice = useInvoice(invoiceId)
  const payments = usePayments()
  const patients = usePatients()
  const current = invoice.data
  const related = (payments.data ?? []).filter((payment) => payment.invoiceId === current?.id)

  return (
    <QueryState isLoading={invoice.isLoading || payments.isLoading || patients.isLoading} isError={invoice.isError} onRetry={() => void invoice.refetch()}>
      {current ? (
        <div className="space-y-6">
          <Breadcrumbs items={[{ label: t('nav.billing'), to: '/app/billing' }, { label: current.number }]} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold">{current.number}</h1>
              <p className="mt-1 text-sm text-slate-500">{findName(patients.data, current.patientId)}</p>
              {current.appointmentId ? (
                <Link className="mt-1 inline-block text-sm font-medium text-teal-700" to={`/app/appointments/${current.appointmentId}`}>{t('billing.forSession')}</Link>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={invoiceStatus(current, payments.data ?? [])} />
              <DeleteIconButton withLabel kind="invoices" id={current.id} name={current.number} onDeleted={() => navigate('/app/billing')} />
            </div>
          </div>
          <section className={cn(cardClass, 'grid gap-4 p-5 sm:grid-cols-4')}>
            <p><span className="block text-xs text-slate-500">{t('billing.issued')}</span>{formatDate(current.issuedOn, i18n.language)}</p>
            <p><span className="block text-xs text-slate-500">{t('common.due')}</span>{formatDate(current.dueOn, i18n.language)}</p>
            <p><span className="block text-xs text-slate-500">{t('common.total')}</span>{formatMoney(invoiceTotal(current), i18n.language)}</p>
            <p><span className="block text-xs text-slate-500">{t('common.balance')}</span>{formatMoney(invoiceBalance(current, payments.data ?? []), i18n.language)}</p>
          </section>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('billing.items')}</h2>
            <DataTable>
              <THead><tr><Th>{t('common.description')}</Th><Th>{t('billing.quantity')}</Th><Th>{t('billing.unitPrice')}</Th><Th>{t('common.total')}</Th></tr></THead>
              <tbody>
                {current.items.map((item, index) => (
                  <tr key={`${item.description}-${index}`} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <Td>{contentText(t, item.descriptionKey, item.description)}</Td>
                    <Td>{item.quantity}</Td>
                    <Td>{formatMoney(item.unitPrice, i18n.language)}</Td>
                    <Td>{formatMoney(item.quantity * item.unitPrice, i18n.language)}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <ul className="space-y-2 md:hidden">
              {current.items.map((item, index) => (
                <li key={`${item.description}-mobile-${index}`} className="flex items-center justify-between gap-3 text-sm">
                  <span>{contentText(t, item.descriptionKey, item.description)}</span>
                  <span>{formatMoney(item.quantity * item.unitPrice, i18n.language)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('billing.payments')}</h2>
            {related.length === 0 ? <p className="text-sm text-slate-500">{t('billing.emptyPayments')}</p> : (
              <ul className="space-y-2 text-sm">
                {related.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-3">
                    <span>{formatDate(payment.paidOn, i18n.language)} · {t(`methods.${payment.method}`)}</span>
                    <span className="flex items-center gap-1">
                      {formatMoney(payment.amount, i18n.language)}
                      <DeleteIconButton kind="payments" id={payment.id} name={formatMoney(payment.amount, i18n.language)} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <EmptyState title={t('billing.notFound')} description={t('billing.notFoundDescription')} />
      )}
    </QueryState>
  )
}
