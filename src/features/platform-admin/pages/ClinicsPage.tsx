import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { Pagination } from '../../../components/shared/Pagination.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { buttonClassName } from '../../../components/ui/styles.ts'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useAdminClinics } from '../../../hooks/use-clinic.ts'
import { formatNumber } from '../../../utils/formatDate.ts'
import { LastActivity, SubscriptionEnd } from '../components/SubscriptionEnd.tsx'

export function ClinicsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const remove = useRecordDelete()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [subscriptionStatus, setSubscriptionStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [params, setParams] = useSearchParams()
  const due = params.get('due') ?? 'all'
  const query = useAdminClinics({
    page,
    search: debouncedSearch,
    status,
    subscriptionStatus,
    due,
  })

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const items = query.data?.items ?? []
  const totalPages = query.data?.totalPages ?? 1

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
      <PageHeader
        title={t('admin.clinics')}
        description={t('admin.clinicsDescription')}
        actions={(
          <Link className={buttonClassName('primary')} to="/admin/clinics/new">
            {t('admin.addClinic')}
          </Link>
        )}
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="min-w-[220px] flex-1">
          <SearchInput label={t('admin.search')} value={search} onChange={setSearch} />
        </div>
        <div className="w-full sm:w-52">
          <Select
            label={t('admin.clinicStatus')}
            hideLabel
            value={status}
            options={[
              { value: 'all', label: t('common.all') },
              { value: 'active', label: t('status.active') },
              { value: 'trial', label: t('status.trial') },
              { value: 'suspended', label: t('status.suspended') },
            ]}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
            }}
          />
        </div>
        <div className="w-full sm:w-52">
          <Select
            label={t('admin.subscriptionStatus')}
            hideLabel
            value={subscriptionStatus}
            options={[
              { value: 'all', label: t('common.all') },
              { value: 'active', label: t('status.active') },
              { value: 'trial', label: t('status.trial') },
              { value: 'past_due', label: t('status.past_due') },
              { value: 'cancelled', label: t('status.cancelled') },
            ]}
            onChange={(event) => {
              setSubscriptionStatus(event.target.value)
              setPage(1)
            }}
          />
        </div>
        <div className="w-full sm:w-52">
          <Select
            label={t('admin.dueFilter')}
            hideLabel
            value={due}
            options={[
              { value: 'all', label: t('admin.dueAll') },
              { value: 'expiring', label: t('admin.dueExpiring') },
              { value: 'dormant', label: t('admin.dueDormant') },
            ]}
            onChange={(event) => {
              const next = new URLSearchParams(params)
              if (event.target.value === 'all') next.delete('due')
              else next.set('due', event.target.value)
              setParams(next, { replace: true })
              setPage(1)
            }}
          />
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState title={t('common.emptyTitle')} description={t('admin.clinicsEmpty')} />
      ) : (
        <>
          <DataTable>
            <THead>
              <tr>
                <Th>{t('common.name')}</Th>
                <Th>{t('admin.owner')}</Th>
                <Th>{t('nav.specialties')}</Th>
                <Th>{t('admin.patients')}</Th>
                <Th>{t('admin.recentAppointments')}</Th>
                <Th>{t('admin.lastActivity')}</Th>
                <Th>{t('admin.subscriptionTitle')}</Th>
                <Th>{t('admin.clinicStatus')}</Th>
                <Th>{t('common.actions')}</Th>
              </tr>
            </THead>
            <tbody>
              {items.map((clinic) => (
                <tr key={clinic.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="min-w-40 font-medium">
                    {clinic.name}
                    <span className="block text-xs font-normal text-slate-500">
                      {t(`admin.structures.${clinic.structure ?? 'clinic'}`)} · /{clinic.slug}
                    </span>
                  </Td>
                  <Td>
                    {clinic.owner?.fullName ?? '—'}
                    {clinic.owner?.phone ? <span className="block text-xs text-slate-500" dir="ltr">{clinic.owner.phone}</span> : null}
                  </Td>
                  <Td className="max-w-56">
                    <span className="line-clamp-2">{Array.isArray(clinic.specialties) ? clinic.specialties.join('، ') || '—' : '—'}</span>
                  </Td>
                  <Td className="font-num">{formatNumber(clinic.patients ?? 0, i18n.language)}</Td>
                  <Td className="font-num">{formatNumber(clinic.recentAppointments ?? 0, i18n.language)}</Td>
                  <Td><LastActivity date={clinic.lastActivityAt} /></Td>
                  <Td>
                    <StatusBadge status={clinic.subscriptionStatus} />
                    <span className="mt-1 block text-xs"><SubscriptionEnd date={clinic.subscriptionEndsAt} /></span>
                  </Td>
                  <Td><StatusBadge status={clinic.status} /></Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <Link className="text-sm font-medium text-teal-700" to={`/admin/clinics/${clinic.id}`}>
                        {t('common.view')}
                      </Link>
                      <RecordActions onEdit={() => navigate(`/admin/clinics/${clinic.id}/edit`)} onDelete={() => remove(`/platform/clinics/${clinic.id}`)} />
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {items.map((clinic) => (
              <RecordCard
                key={clinic.id}
                title={clinic.name}
                meta={(
                  <div className="space-y-1 text-sm text-slate-500">
                    <p>{clinic.owner?.fullName ?? '—'}</p>
                    <p>{t('admin.patients')}: <span className="font-num">{formatNumber(clinic.patients ?? 0, i18n.language)}</span> · <LastActivity date={clinic.lastActivityAt} /></p>
                    <p><SubscriptionEnd date={clinic.subscriptionEndsAt} /></p>
                    <StatusBadge status={clinic.status} />
                  </div>
                )}
                action={(
                  <div className="flex flex-col items-end gap-2">
                    <Link className="text-sm font-medium text-teal-700" to={`/admin/clinics/${clinic.id}`}>
                      {t('common.view')}
                    </Link>
                    <RecordActions onEdit={() => navigate(`/admin/clinics/${clinic.id}/edit`)} onDelete={() => remove(`/platform/clinics/${clinic.id}`)} />
                  </div>
                )}
              />
            ))}
          </MobileCards>
          <Pagination page={page} pages={totalPages} onPage={setPage} />
        </>
      )}
    </QueryState>
  )
}
