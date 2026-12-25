import { useRef, useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'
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
import { useAdminClinic, useChangeOwnerEmail, useClinicStatus, useResetOwnerPassword, useSaveClinicLogo, useSaveClinicNotes } from '../../../hooks/use-clinic.ts'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { generatePassword, logoDataUrl } from '../admin-data.ts'
import { LastActivity } from '../components/SubscriptionEnd.tsx'
import { WelcomeMessage } from '../components/WelcomeMessage.tsx'
import { ClinicLog } from '../components/ClinicLog.tsx'
import { SubscriptionPanel } from '../components/SubscriptionBilling.tsx'
import type { ClinicStatus } from '../../../types/clinic.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatNumber, formatTime } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'

export function ClinicDetailsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const remove = useRecordDelete(() => navigate('/admin/clinics'))
  const { clinicId = '' } = useParams()
  const query = useAdminClinic(clinicId)
  const update = useClinicStatus()
  const [confirmSuspend, setConfirmSuspend] = useState(false)
  const saveNotes = useSaveClinicNotes()
  const resetPassword = useResetOwnerPassword()
  const [notes, setNotes] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const changeEmail = useChangeOwnerEmail()
  const [emailDraft, setEmailDraft] = useState<string | null>(null)
  const current = query.data?.clinic
  const saveLogo = useSaveClinicLogo()
  const logoInput = useRef<HTMLInputElement>(null)

  const onLogoPicked = async (file: File | undefined) => {
    if (!file || !current) return
    if (!file.type.startsWith('image/')) {
      toast.error(t('admin.logoNotImage'))
      return
    }
    try {
      const dataUrl = await logoDataUrl(file)
      await saveLogo.mutateAsync({ id: current.id, dataUrl })
      toast.success(t('admin.logoSaved'))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('admin.actionFailed')))
    }
  }

  const onLogoRemove = async () => {
    if (!current) return
    try {
      await saveLogo.mutateAsync({ id: current.id, dataUrl: null })
      toast.success(t('admin.logoRemoved'))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('admin.actionFailed')))
    }
  }
  const bookingPath = current ? `/book/${current.slug}` : ''

  function setStatus(status: ClinicStatus) {
    if (!current) return
    update.mutate(
      { id: current.id, status },
      { onSuccess: () => toast.success(t('admin.statusSaved')) },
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

  function saveOwnerEmail() {
    if (!current || !emailDraft) return
    changeEmail.mutate(
      { id: current.id, email: emailDraft.trim() },
      {
        onSuccess: () => {
          setEmailDraft(null)
          toast.success(t('admin.ownerEmailSaved'))
        },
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
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={() => logoInput.current?.click()}
                  disabled={saveLogo.isPending}
                  title={current.logo ? t('admin.changeLogo') : t('admin.uploadLogo')}
                  className="group relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white text-slate-400 hover:border-teal-500 dark:border-slate-600 dark:bg-slate-900"
                >
                  {current.logo ? (
                    <img src={current.logo} alt="" className="h-full w-full object-contain p-1" />
                  ) : (
                    <Camera className="h-5 w-5" aria-hidden />
                  )}
                  <span className="sr-only">{current.logo ? t('admin.changeLogo') : t('admin.uploadLogo')}</span>
                </button>
                <input
                  ref={logoInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    void onLogoPicked(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
                {current.logo ? (
                  <button type="button" onClick={() => void onLogoRemove()} disabled={saveLogo.isPending} className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline">
                    <Trash2 className="h-3 w-3" aria-hidden />
                    {t('admin.removeLogo')}
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500">{t('admin.uploadLogo')}</span>
                )}
              </div>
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

          <section className={cn(cardClass, 'p-5')}>
            <SubscriptionPanel details={query.data} />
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
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setConfirmReset(true)} disabled={resetPassword.isPending}>{t('admin.resetOwnerPassword')}</Button>
                    <Button variant="secondary" onClick={() => setEmailDraft(query.data.owner?.email ?? '')}>{t('admin.changeOwnerEmail')}</Button>
                  </div>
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
                    {item.enabled ? `${formatTime(item.start, i18n.language)} – ${formatTime(item.end, i18n.language)}` : t('booking.closedDay')}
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

          <Modal open={emailDraft !== null} title={t('admin.changeOwnerEmail')} onClose={() => setEmailDraft(null)}>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                saveOwnerEmail()
              }}
            >
              <Input label={t('admin.ownerLoginEmail')} type="email" dir="ltr" required value={emailDraft ?? ''} onChange={(event) => setEmailDraft(event.target.value)} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setEmailDraft(null)}>{t('common.cancel')}</Button>
                <Button type="submit" disabled={changeEmail.isPending || !emailDraft?.trim()}>{changeEmail.isPending ? t('common.saving') : t('common.save')}</Button>
              </div>
            </form>
          </Modal>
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
