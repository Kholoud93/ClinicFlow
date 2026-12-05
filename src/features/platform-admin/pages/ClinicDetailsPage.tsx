import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { buttonClassName, cardClass } from '../../../components/ui/styles.ts'
import { useAdminClinic, useClinicStatus } from '../../../hooks/use-clinic.ts'
import type { ClinicStatus } from '../../../types/clinic.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'

export function ClinicDetailsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const remove = useRecordDelete(() => navigate('/admin/clinics'))
  const { clinicId = '' } = useParams()
  const query = useAdminClinic(clinicId)
  const update = useClinicStatus()
  const [confirmSuspend, setConfirmSuspend] = useState(false)
  const current = query.data?.clinic
  const bookingPath = current ? `/book/${current.slug}` : ''

  function setStatus(status: ClinicStatus) {
    if (!current) return
    update.mutate(
      { id: current.id, status },
      { onSuccess: () => toast.success(t('admin.statusSaved')) },
    )
  }

  async function copyBookingUrl() {
    if (!current) return
    const url = `${window.location.origin}${bookingPath}`
    await navigator.clipboard.writeText(url)
    toast.success(t('admin.bookingUrlCopied'))
  }

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
      {current && query.data ? (
        <div className="space-y-6">
          <Breadcrumbs items={[{ label: t('nav.clinics'), to: '/admin/clinics' }, { label: current.name }]} />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              {current.logo ? (
                <img src={current.logo} alt="" className="h-14 w-14 rounded-xl object-cover" />
              ) : null}
              <div>
                <h1 className="text-2xl font-semibold">{current.name}</h1>
                <p className="mt-1 text-sm text-slate-500">{current.city}, {current.country}</p>
                <p className="mt-1 text-xs text-slate-500">/{current.slug} · {t(`clinicTypes.${current.type ?? 'mental-health'}`)}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={current.status} />
              <StatusBadge status={current.subscriptionStatus} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link className={buttonClassName('secondary')} to={`/admin/clinics/${current.id}/edit`}>
              {t('admin.editClinic')}
            </Link>
            <RecordActions onDelete={() => remove(`/platform/clinics/${current.id}`)} />
            {current.status !== 'suspended' ? (
              <Link className={buttonClassName('secondary')} to={bookingPath} target="_blank" rel="noreferrer">
                {t('admin.viewBooking')}
              </Link>
            ) : null}
            <Button variant="secondary" onClick={() => void copyBookingUrl()}>{t('admin.copyBookingUrl')}</Button>
          </div>

          <section className={cn(cardClass, 'grid gap-4 p-5 sm:grid-cols-2')}>
            <h2 className="sm:col-span-2 text-base font-semibold">{t('admin.overview')}</h2>
            <p><span className="block text-xs text-slate-500">{t('common.phone')}</span>{current.phone}</p>
            <p><span className="block text-xs text-slate-500">{t('common.email')}</span>{current.email}</p>
            <p><span className="block text-xs text-slate-500">{t('admin.website')}</span>{current.website || '—'}</p>
            <p><span className="block text-xs text-slate-500">{t('common.address')}</span>{[current.buildingNumber, current.address, current.area].filter(Boolean).join(', ')}</p>
            <p><span className="block text-xs text-slate-500">{t('common.plan')}</span>{t(`plans.${current.plan}`)}</p>
            <p><span className="block text-xs text-slate-500">{t('admin.fee')}</span>{t(`admin.feePer.${current.plan}`, { fee: formatMoney(current.annualFee, i18n.language) })}</p>
            <p><span className="block text-xs text-slate-500">{t('admin.subscriptionStart')}</span>{current.subscriptionStartsAt ? formatDate(current.subscriptionStartsAt, i18n.language) : '—'}</p>
            <p><span className="block text-xs text-slate-500">{t('admin.subscriptionEnd')}</span>{current.subscriptionEndsAt ? formatDate(current.subscriptionEndsAt, i18n.language) : '—'}</p>
            <p><span className="block text-xs text-slate-500">{t('admin.created')}</span>{formatDate(current.createdAt, i18n.language)}</p>
            <p><span className="block text-xs text-slate-500">{t('admin.patients')}</span>{query.data.patients}</p>
            <p className="sm:col-span-2"><span className="block text-xs text-slate-500">{t('common.description')}</span>{current.description || '—'}</p>
          </section>

          <section className={cn(cardClass, 'grid gap-4 p-5 sm:grid-cols-2')}>
            <h2 className="sm:col-span-2 text-base font-semibold">{t('admin.owner')}</h2>
            {query.data.owner ? (
              <>
                <p><span className="block text-xs text-slate-500">{t('common.name')}</span>{query.data.owner.fullName}</p>
                <p><span className="block text-xs text-slate-500">{t('common.email')}</span>{query.data.owner.email}</p>
                <p><span className="block text-xs text-slate-500">{t('common.phone')}</span>{query.data.owner.phone}</p>
                <p><span className="block text-xs text-slate-500">{t('admin.membershipRole')}</span>{query.data.owner.membership?.role ?? 'owner'}</p>
              </>
            ) : (
              <p className="sm:col-span-2 text-sm text-slate-500">{t('admin.noOwner')}</p>
            )}
          </section>

          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('nav.specialties')}</h2>
            {query.data.specialties.length === 0 ? (
              <p className="text-sm text-slate-500">{t('admin.noSpecialties')}</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {query.data.specialties.map((item) => (
                  <li key={item.id} className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700">
                    {item.name}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('admin.sectionHours')}</h2>
            <ul className="space-y-2 text-sm">
              {current.workingHours.map((item) => (
                <li key={item.day} className="flex justify-between gap-3">
                  <span>{t(`days.${['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][item.day]}`)}</span>
                  <span className="text-slate-500">
                    {item.enabled ? `${item.start} – ${item.end}` : t('booking.closedDay')}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('admin.changeStatus')}</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={current.status === 'active' || update.isPending} onClick={() => setStatus('active')}>{t('admin.activate')}</Button>
              <Button variant="secondary" disabled={current.status === 'trial' || update.isPending} onClick={() => setStatus('trial')}>{t('admin.setTrial')}</Button>
              <Button variant="danger" disabled={current.status === 'suspended' || update.isPending} onClick={() => setConfirmSuspend(true)}>{t('admin.suspend')}</Button>
            </div>
            {query.data.doctors.length > 0 ? (
              <ul className="mt-4 space-y-2 text-sm">
                {query.data.doctors.map((doctor) => (
                  <li key={doctor.id} className="flex justify-between gap-3">
                    <span>{fullName(doctor)}</span>
                    <StatusBadge status={doctor.status} />
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <ConfirmDialog
            open={confirmSuspend}
            title={t('admin.suspendTitle')}
            message={t('admin.suspendMessage')}
            confirmLabel={t('admin.suspend')}
            cancelLabel={t('common.cancel')}
            onCancel={() => setConfirmSuspend(false)}
            onConfirm={() => {
              setStatus('suspended')
              setConfirmSuspend(false)
            }}
          />
        </div>
      ) : (
        <EmptyState title={t('admin.notFound')} description={t('admin.notFoundDescription')} />
      )}
    </QueryState>
  )
}
