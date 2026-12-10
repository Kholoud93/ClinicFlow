import { FileText } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useInvoices, usePatients, usePayments } from '../../../hooks/use-clinic.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney } from '../../../utils/formatDate.ts'
import { invoiceBalance, invoiceStatus, invoiceTotal } from '../../../utils/invoice.ts'
import { findName } from '../../../utils/people.ts'

/** Recent invoices beside the day's appointments, with a switch to show only what is still owed. */
export function DashboardInvoices() {
  const { t, i18n } = useTranslation()
  const invoices = useInvoices()
  const payments = usePayments()
  const patients = usePatients()
  const [owedOnly, setOwedOnly] = useState(true)
  const paid = payments.data ?? []

  const rows = (invoices.data ?? [])
    .filter((invoice) => !invoice.voided)
    .map((invoice) => ({ invoice, balance: invoiceBalance(invoice, paid), status: invoiceStatus(invoice, paid) }))
    .filter((row) => !owedOnly || row.balance > 0)
    .sort((a, b) => b.invoice.issuedOn.localeCompare(a.invoice.issuedOn))
    .slice(0, 8)
  const owedTotal = (invoices.data ?? []).filter((invoice) => invoice.currency !== 'USD').reduce((sum, invoice) => sum + invoiceBalance(invoice, paid), 0)
  const money = (value: number) => formatMoney(value, i18n.language)

  return (
    <section className={cn(cardClass, 'p-4 sm:p-5')}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
          <FileText className="h-5 w-5 text-teal-600" />
          {t('dashboard.invoices')}
        </h2>
        <Link to="/app/billing" className="text-sm font-medium text-teal-700 dark:text-teal-300">{t('dashboard.viewAll')}</Link>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
        <input type="checkbox" checked={owedOnly} onChange={(event) => setOwedOnly(event.target.checked)} />
        {t('dashboard.owedOnly')}
      </label>
      {owedTotal > 0 ? <p className="mt-2 text-sm font-medium text-amber-700 dark:text-amber-300">{t('dashboard.owedTotal', { amount: money(owedTotal) })}</p> : null}
      {invoices.isLoading || payments.isLoading ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('common.loading')}</p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('dashboard.noInvoices')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map(({ invoice, balance, status }) => (
            <li key={invoice.id}>
              <Link to={`/app/billing/${invoice.id}`} className="flex items-center justify-between gap-3 rounded-lg px-1 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                    {findName(patients.data ?? [], invoice.patientId)}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {invoice.number} · {formatDate(invoice.issuedOn, i18n.language)}
                  </span>
                </span>
                <span className="shrink-0 text-end">
                  <span className="block text-sm font-semibold">{formatMoney(balance > 0 ? balance : invoiceTotal(invoice), i18n.language, invoice.currency)}</span>
                  <StatusBadge status={status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
