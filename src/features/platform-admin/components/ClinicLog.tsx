import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Pagination } from '../../../components/shared/Pagination.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { usePlatformLogs } from '../../../hooks/use-clinic.ts'
import { formatTimestamp } from '../../../utils/formatDate.ts'

/** What the platform team did, newest first; for one clinic when `clinicId` is given. */
export function ClinicLog({ clinicId }: { clinicId?: string }) {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const query = usePlatformLogs(page, clinicId)
  const items = query.data?.items ?? []

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{t('admin.logEmpty')}</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                <span>
                  <span className="font-medium">{t(`admin.logActions.${item.action}`, { defaultValue: item.action })}</span>
                  {!clinicId && item.clinicName ? (
                    <>
                      {' · '}
                      {item.clinicId ? <Link className="text-teal-700 dark:text-teal-300" to={`/admin/clinics/${item.clinicId}`}>{item.clinicName}</Link> : item.clinicName}
                    </>
                  ) : null}
                  {item.detail ? <span className="text-slate-500">{' · '}<bdi>{item.detail}</bdi></span> : null}
                </span>
                <span className="text-xs text-slate-500">{item.actorName} · <span className="font-num">{formatTimestamp(item.createdAt, i18n.language)}</span></span>
              </li>
            ))}
          </ul>
          <Pagination page={page} pages={query.data?.totalPages ?? 1} onPage={setPage} />
        </>
      )}
    </QueryState>
  )
}
