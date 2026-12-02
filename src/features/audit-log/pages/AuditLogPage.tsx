import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { Pagination } from '../../../components/shared/Pagination.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Badge, type BadgeTone } from '../../../components/ui/Badge.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useAuditLog, useCurrentClinic, usePatients } from '../../../hooks/use-clinic.ts'
import { auditActions, type AuditAction, type AuditFilters } from '../../../types/audit.types.ts'
import { formatTimestamp } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'

const oversightRoles = ['owner', 'admin']

function actionTone(action: AuditAction): BadgeTone {
  if (action.endsWith('.view') || action.endsWith('.list')) return 'neutral'
  if (action === 'record.sign') return 'success'
  if (action === 'prescription.cancel') return 'danger'
  return 'info'
}

export function AuditLogPage() {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic()
  const patients = usePatients()
  const [filters, setFilters] = useState<AuditFilters>({ page: 1 })
  const log = useAuditLog(filters)

  if (clinic.data && !oversightRoles.includes(clinic.data.myRole ?? '')) {
    return <Navigate to="/app" replace />
  }

  function update(patch: Partial<AuditFilters>) {
    setFilters((current) => ({ ...current, ...patch, page: 1 }))
  }

  const items = log.data?.items ?? []
  const patientCell = (patientId: string | null, name: string) =>
    patientId ? <Link className="text-teal-700 hover:underline" to={`/app/patients/${patientId}`}>{name || '—'}</Link> : '—'

  return (
    <div>
      <PageHeader title={t('audit.title')} description={t('audit.description')} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          label={t('common.patient')}
          value={filters.patientId ?? ''}
          onChange={(event) => update({ patientId: event.target.value || undefined })}
          options={[
            { value: '', label: t('audit.allPatients') },
            ...(patients.data ?? []).map((patient) => ({ value: patient.id, label: fullName(patient) })),
          ]}
        />
        <Select
          label={t('audit.action')}
          value={filters.action ?? ''}
          onChange={(event) => update({ action: (event.target.value || undefined) as AuditAction | undefined })}
          options={[
            { value: '', label: t('audit.allActions') },
            ...auditActions.map((action) => ({ value: action, label: t(`audit.actions.${action}`) })),
          ]}
        />
        <Input label={t('audit.from')} type="date" value={filters.from ?? ''} onChange={(event) => update({ from: event.target.value || undefined })} />
        <Input label={t('audit.to')} type="date" value={filters.to ?? ''} onChange={(event) => update({ to: event.target.value || undefined })} />
      </div>

      <QueryState isLoading={log.isLoading} isError={log.isError} onRetry={() => void log.refetch()}>
        {items.length === 0 ? (
          <EmptyState title={t('common.emptyTitle')} description={t('audit.empty')} />
        ) : (
          <>
            <DataTable>
              <THead>
                <tr>
                  <Th>{t('audit.when')}</Th>
                  <Th>{t('audit.who')}</Th>
                  <Th>{t('audit.action')}</Th>
                  <Th>{t('common.patient')}</Th>
                </tr>
              </THead>
              <tbody>
                {items.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <Td className="whitespace-nowrap">{formatTimestamp(entry.createdAt, i18n.language)}</Td>
                    <Td>
                      <span className="font-medium">{entry.userName}</span>
                      {entry.role ? <span className="ms-1 text-xs text-slate-500">({t(`audit.roles.${entry.role}`, { defaultValue: entry.role })})</span> : null}
                    </Td>
                    <Td><Badge tone={actionTone(entry.action)}>{t(`audit.actions.${entry.action}`)}</Badge></Td>
                    <Td>{patientCell(entry.patientId, entry.patientName)}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <MobileCards>
              {items.map((entry) => (
                <RecordCard
                  key={entry.id}
                  title={t(`audit.actions.${entry.action}`)}
                  meta={
                    <p>
                      {entry.userName} · {entry.patientName || '—'}
                      <br />
                      {formatTimestamp(entry.createdAt, i18n.language)}
                    </p>
                  }
                />
              ))}
            </MobileCards>
            <Pagination
              page={filters.page}
              pages={log.data?.totalPages ?? 1}
              onPage={(page) => setFilters((current) => ({ ...current, page }))}
            />
          </>
        )}
      </QueryState>
    </div>
  )
}
