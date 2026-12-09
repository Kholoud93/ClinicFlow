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
import { useAdminClinic, useClinicStatus, useRenewClinic, useResetOwnerPassword, useSaveClinicNotes } from '../../../hooks/use-clinic.ts'
import { Input } from '../../../components/ui/Input.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { generatePassword } from '../admin-data.ts'
import { LastActivity, SubscriptionEnd } from '../components/SubscriptionEnd.tsx'
import { WelcomeMessage } from '../components/WelcomeMessage.tsx'
import { ClinicLog } from '../components/ClinicLog.tsx'
import { todayIso } from '../../../utils/formatDate.ts'
import type { ClinicStatus } from '../../../types/clinic.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatMoney, formatNumber } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'

export function ClinicDetailsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const remove = useRecordDelete(() => navigate('/admin/clinics'))
  const { clinicId = '' } = useParams()
  const query = useAdminClinic(clinicId)
  const update = useClinicStatus()
  const [confirmSuspend, setConfirmSuspend] = useState(false)
  const renew = useRenewClinic()
  const saveNotes = useSaveClinicNotes()
  const resetPassword = useResetOwnerPassword()
  const [renewOpen, setRenewOpen] = useState(false)
  const [renewAmount, setRenewAmount] = useState('')
  const [renewDate, setRenewDate] = useState(todayIso())
  const [renewNote, setRenewNote] = useState('')
  const [notes, setNotes] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const current = query.data?.clinic
  const bookingPath = current ? `/book/${current.slug}` : ''

  function setStatus(status: ClinicStatus) {
    if (!current) return
    update.mutate(
      { id: current.id, status },
      { onSuccess: () => toast.success(t('admin.statusSaved')) },
    )
  }

  function submitRenew() {
    if (!current) return
    const amount = renewAmount.trim() === '' ? undefined : Number(renewAmount)
    renew.mutate(
      { id: current.id, amount, paidAt: renewDate || undefined, note: renewNote.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(t('admin.renewed'))
          setRenewOpen(false)
          setRenewAmount('')
          setRenewNote('')
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('admin.actionFailed'))),
      },
    )
  }

  function doResetPassword() {
    if (!current) return
    const password = generatePassword()
    setConfirmReset(false)
    resetPassword.mutate(
      { id: current.id, password },
      {
        onSuccess: () => setNewPassword(password),
        onError: (error) => toast.error(getApiErrorMessage(error, t('admin.actionFailed'))),
      },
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
                <img src={current.logo} alt="" className="h-14 w-14 rounded-xl bg-white object-contain p-1" />
              ) : null}
              <div>
                <h1 className="text-2xl font-semibold">{current.name}</h1>
                <p className="mt-1 text-sm text-slate-500">{current.city}, {current.country}</p>
                <p className="mt-1 text-xs text-slate-500">/{current.slug} · {t(`admin.structures.${current.structure ?? 'clinic'}`)} · {t(`clinicTypes.${current.type ?? 'mental-health'}`)}</p>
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

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {[
              [t('admin.patients'), formatNumber(query.data.patients, i18n.language)],
              [t('admin.staffCount'), formatNumber(query.data.usage.staff, i18n.language)],
              [t('admin.appointmentsThisMonth'), formatNumber(query.data.usage.appointmentsThisMonth, i18n.language)],
              [t('admin.invoicesThisMonth'), formatNumber(query.data.usage.invoicesThisMonth, i18n.language)],
            ].map(([label, value]) => (
              <div key={label} className={cn(cardClass, 'p-4')}>
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 font-num text-2xl font-semibold">{value}</p>
              </div>
            ))}
            <div className={cn(cardClass, 'p-4')}>
              <p className="text-xs text-slate-500">{t('admin.lastActivity')}</p>
              <p className="mt-1 text-lg font-semibold"><LastActivity date={query.data.usage.lastActivityAt} /></p>
            </div>
          </section>

          <section className={cn(cardClass, 'space-y-4 p-5')}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">{t('admin.subscriptionTitle')}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {t(`plans.${current.plan}`)} · {t(`admin.feePer.${current.plan}`, { fee: formatMoney(current.annualFee, i18n.language) })}
                </p>
                <p className="mt-1 text-sm">{t('admin.subscriptionEnd')}: <SubscriptionEnd date={current.subscriptionEndsAt} /></p>
              </div>
              <Button onClick={() => setRenewOpen((open) => !open)} aria-expanded={renewOpen}>{t('admin.renew')}</Button>
            </div>
            {renewOpen ? (
              <div className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-3 dark:border-slate-700">
                <Input label={t('admin.paidAmount')} type="number" min={0} placeholder={String(current.annualFee)} value={renewAmount} onChange={(event) => setRenewAmount(event.target.value)} />
                <Input label={t('admin.paidOn')} type="date" value={renewDate} onChange={(event) => setRenewDate(event.target.value)} />
                <Input label={t('admin.paymentNote')} value={renewNote} onChange={(event) => setRenewNote(event.target.value)} />
                <p className="text-xs text-slate-500 sm:col-span-2">{t(`admin.renewHint.${current.plan === 'monthly' ? 'monthly' : 'yearly'}`)}</p>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setRenewOpen(false)}>{t('common.cancel')}</Button>
                  <Button onClick={submitRenew} disabled={renew.isPending}>{t('admin.confirmRenew')}</Button>
                </div>
              </div>
            ) : null}
            <div>
              <h3 className="mb-2 text-sm font-semibold">{t('admin.paymentsTitle')}</h3>
              {query.data.payments.length === 0 ? (
                <p className="text-sm text-slate-500">{t('admin.paymentsEmpty')}</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                  {query.data.payments.map((payment) => (
                    <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>
                        <span className="font-num font-semibold">{formatMoney(payment.amount, i18n.language)}</span>
                        <span className="ms-2 text-slate-500">{formatDate(payment.paidAt, i18n.language)}</span>
                        {payment.note ? <span className="ms-2 text-slate-500">· {payment.note}</span> : null}
                      </span>
                      <span className="text-xs text-slate-500">
                        {t('admin.coversUntil', { date: formatDate(payment.periodEndsAt, i18n.language) })}{payment.recordedBy ? ` · ${payment.recordedBy}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className={cn(cardClass, 'space-y-3 p-5')}>
            <Textarea
              label={t('admin.notesLabel')}
              className="font-body"
              placeholder={t('admin.notesPlaceholder')}
              value={notes ?? query.data.adminNotes}
              onChange={(event) => setNotes(event.target.value)}
            />
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">{t('admin.notesHint')}</p>
              <Button
                variant="secondary"
                disabled={notes === null || notes === query.data.adminNotes || saveNotes.isPending}
                onClick={() => saveNotes.mutate(
                  { id: current.id, notes: notes ?? '' },
                  {
                    onSuccess: () => {
                      toast.success(t('admin.notesSaved'))
                      setNotes(null)
                    },
                    onError: (error) => toast.error(getApiErrorMessage(error, t('admin.actionFailed'))),
                  },
                )}
              >
                {t('common.save')}
              </Button>
            </div>
          </section>

          <section className={cn(cardClass, 'grid gap-4 p-5 sm:grid-cols-2')}>
            <h2 className="sm:col-span-2 text-base font-semibold">{t('admin.overview')}</h2>
            <p><span className="block text-xs text-slate-500">{t('common.phone')}</span>{current.phone}</p>
            <p><span className="block text-xs text-slate-500">{t('common.email')}</span>{current.email}</p>
            <p><span className="block text-xs text-slate-500">{t('admin.website')}</span>{current.website || '—'}</p>
            <p><span className="block text-xs text-slate-500">{t('common.address')}</span>{[current.buildingNumber, current.address, current.area].filter(Boolean).join(', ')}</p>
            <p><span className="block text-xs text-slate-500">{t('admin.subscriptionStart')}</span>{current.subscriptionStartsAt ? formatDate(current.subscriptionStartsAt, i18n.language) : '—'}</p>
            <p><span className="block text-xs text-slate-500">{t('admin.created')}</span>{formatDate(current.createdAt, i18n.language)}</p>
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
                <div className="sm:col-span-2">
                  <Button variant="secondary" onClick={() => setConfirmReset(true)} disabled={resetPassword.isPending}>{t('admin.resetOwnerPassword')}</Button>
                  <p className="mt-1 text-xs text-slate-500">{t('admin.resetOwnerPasswordHint')}</p>
                </div>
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

          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('admin.logTitle')}</h2>
            <ClinicLog clinicId={current.id} />
          </section>

          <ConfirmDialog
            open={confirmReset}
            title={t('admin.resetOwnerPassword')}
            message={t('admin.resetOwnerPasswordConfirm', { name: query.data.owner?.fullName ?? '' })}
            confirmLabel={t('admin.resetOwnerPassword')}
            cancelLabel={t('common.cancel')}
            onCancel={() => setConfirmReset(false)}
            onConfirm={doResetPassword}
          />
          {newPassword && query.data.owner ? (
            <WelcomeMessage
              open
              title={t('admin.newPasswordTitle')}
              clinicName={current.name}
              ownerName={query.data.owner.fullName}
              email={query.data.owner.email}
              phone={query.data.owner.phone}
              password={newPassword}
              slug={current.slug}
              onClose={() => setNewPassword('')}
            />
          ) : null}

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
