import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAppointmentInvoices, useInvoiceForAppointment } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Currency } from '../../../types/catalog.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatMoney } from '../../../utils/formatDate.ts'

/** The session's invoice, or a button to raise one at the service price. */
export function AppointmentBillingCard({ appointment, price, currency = 'EGP', byPulse = false, fromPackage = false }: { appointment: Appointment; price?: number; currency?: Currency; byPulse?: boolean; fromPackage?: boolean }) {
  const needsPulses = byPulse && appointment.pulses == null
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const invoices = useAppointmentInvoices(appointment.id, true)
  const create = useInvoiceForAppointment()
  const invoice = (invoices.data ?? []).find((item) => !item.voided)

  if (appointment.patientPackageId || invoices.isLoading) return null
  // A session the patient's package will pay for gets no bill of its own (one raised before stays shown).
  if (fromPackage && !invoice) return null

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('appointments.billing.title')}</h2>
      {invoice ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Link className="font-medium text-teal-700" to={`/app/billing/${invoice.id}`}>{invoice.number}</Link>
          <span className="text-slate-500">{formatMoney(invoice.total ?? 0, i18n.language, invoice.currency)}</span>
          {invoice.status ? <StatusBadge status={invoice.status} /> : null}
        </p>
      ) : appointment.status === 'cancelled' ? (
        <p className="mt-2 text-sm text-slate-500">{t('appointments.billing.cancelled')}</p>
      ) : needsPulses ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 dark:bg-amber-950/40">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-200">{t('pulses.recordFirst')}</p>
          {appointment.status === 'no-show' ? null : (
            <Button variant="secondary" onClick={() => window.dispatchEvent(new Event('open-pulses'))}>{t('pulses.recordNow')}</Button>
          )}
        </div>
      ) : byPulse && price === 0 ? (
        <p className="mt-2 text-sm text-slate-500">{t('pulses.covered')} {t('pulses.coveredShare', { count: appointment.pulses ?? 0 })}</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {appointment.status === 'completed' ? t('appointments.billing.notInvoiced') : t('appointments.billing.inAdvance')}
          </p>
          <Button
            disabled={create.isPending}
            onClick={() =>
              create.mutate(appointment.id, {
                onSuccess: (saved) => {
                  toast.success(t('billing.savedInvoice'))
                  navigate(`/app/billing/${saved.id}`)
                },
                onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
              })
            }
          >
            {price !== undefined ? t('appointments.billing.createFor', { amount: formatMoney(price, i18n.language, currency) }) : t('appointments.billing.create')}
          </Button>
        </div>
      )}
    </section>
  )
}
