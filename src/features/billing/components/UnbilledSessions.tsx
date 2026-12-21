import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useDoctors, useInvoiceForAppointment, usePatients, useUnbilledSessions } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { formatDateTime, formatMoney } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'

/** Completed sessions that still need an invoice (package sessions are excluded). */
export function UnbilledSessions() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const sessions = useUnbilledSessions()
  const patients = usePatients()
  const doctors = useDoctors()
  const create = useInvoiceForAppointment()

  function invoice(appointmentId: string) {
    create.mutate(appointmentId, {
      onSuccess: (saved) => {
        toast.success(t('billing.savedInvoice'))
        navigate(`/app/billing/${saved.id}`)
      },
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    })
  }

  const items = sessions.data ?? []
  if (sessions.isLoading) return null
  if (items.length === 0) {
    return <EmptyState title={t('billing.unbilledEmptyTitle')} description={t('billing.unbilledEmpty')} />
  }

  // A laser session is billed once its pulses are recorded, on the visit's page.
  const action = (item: (typeof items)[number]) => item.needsPulses
    ? <Link className="text-sm font-medium text-teal-700" to={`/app/appointments/${item.appointmentId}`}>{t('pulses.record')}</Link>
    : <Button size="sm" disabled={create.isPending} onClick={() => invoice(item.appointmentId)}>{t('billing.createInvoice')}</Button>

  return (
    <>
      <p className="mb-3 text-sm text-slate-500">{t('billing.unbilledHint')}</p>
      <DataTable>
        <THead>
          <tr>
            <Th>{t('common.date')}</Th>
            <Th>{t('common.patient')}</Th>
            <Th>{t('common.doctor')}</Th>
            <Th>{t('common.service')}</Th>
            <Th>{t('common.amount')}</Th>
            <Th>{t('common.actions')}</Th>
          </tr>
        </THead>
        <tbody>
          {items.map((item) => (
            <tr key={item.appointmentId} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
              <Td className="whitespace-nowrap">
                <Link className="text-teal-700" to={`/app/appointments/${item.appointmentId}`}>{formatDateTime(item.date, item.time, i18n.language)}</Link>
              </Td>
              <Td>{findName(patients.data, item.patientId)}</Td>
              <Td>{findName(doctors.data, item.doctorId)}</Td>
              <Td><span dir="auto">{item.serviceName}</span></Td>
              <Td>{item.needsPulses ? <span className="text-amber-700 dark:text-amber-300">{t('pulses.notRecorded')}</span> : formatMoney(item.price, i18n.language, item.currency)}</Td>
              <Td>{action(item)}</Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      <MobileCards>
        {items.map((item) => (
          <RecordCard
            key={item.appointmentId}
            title={findName(patients.data, item.patientId)}
            meta={
              <>
                <p>{formatDateTime(item.date, item.time, i18n.language)} · {findName(doctors.data, item.doctorId)}</p>
                <p dir="auto">{item.serviceName} · {item.needsPulses ? t('pulses.notRecorded') : formatMoney(item.price, i18n.language, item.currency)}</p>
              </>
            }
            action={action(item)}
          />
        ))}
      </MobileCards>
    </>
  )
}
