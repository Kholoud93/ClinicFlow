import { useTranslation } from 'react-i18next'
import { useAppointmentInvoices, useCan } from '../../../hooks/use-clinic.ts'
import { formatMoney } from '../../../utils/formatDate.ts'

/**
 * Shown when cancelling a visit: money taken for it stays where it is, so the desk is told
 * what to do with it. A paid invoice is refunded (or moved to the balance) from the invoice;
 * a deposit not yet used waits in the patient's balance.
 */
export function CancelMoneyNote({ appointmentId, deposit = 0 }: { appointmentId: string; deposit?: number }) {
  const { t, i18n } = useTranslation()
  const canSeeBills = useCan('billing.view')
  const invoices = useAppointmentInvoices(appointmentId, canSeeBills)
  const paid = (invoices.data ?? []).find((item) => !item.voided && (item.status === 'paid' || item.status === 'partial'))
  const text = paid
    ? t('appointments.cancelMoney.paid', { number: paid.number })
    : deposit > 0
      ? t('appointments.cancelMoney.deposit', { amount: formatMoney(deposit, i18n.language) })
      : ''
  if (!text) return null
  return <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">{text}</p>
}
