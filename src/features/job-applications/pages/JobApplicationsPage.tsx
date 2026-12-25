import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Mail, Phone, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { jobApplicationsApi } from '../../../services/job-applications-api.ts'
import { applicationStatuses, type ApplicationStatus, type JobApplication } from '../../../types/job-application.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatTimestamp } from '../../../utils/formatDate.ts'

const key = ['job-applications']

/** Requests to join the team sent from the clinic's website, each with its CV. */
export function JobApplicationsPage() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: key, queryFn: jobApplicationsApi.list })
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ApplicationStatus }) => jobApplicationsApi.setStatus(id, status),
    onSuccess: refresh,
    onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
  })
  const remove = useMutation({
    mutationFn: (id: string) => jobApplicationsApi.remove(id),
    onSuccess: async () => {
      await refresh()
      toast.success(t('applications.deleted'))
    },
    onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
  })
  const [deleting, setDeleting] = useState<JobApplication | null>(null)
  const [downloading, setDownloading] = useState('')

  async function downloadCv(item: JobApplication) {
    setDownloading(item.id)
    try {
      const blob = await jobApplicationsApi.cv(item.id)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = item.fileName || `${item.fullName} CV`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorMessage')))
    } finally {
      setDownloading('')
    }
  }

  const items = query.data ?? []
  const fresh = items.filter((item) => item.status === 'new').length

  return (
    <div>
      <PageHeader title={t('applications.title')} description={fresh ? t('applications.newCount', { count: fresh }) : undefined} />
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
        {items.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {items.map((item) => (
              <article key={item.id} className={cn(cardClass, 'space-y-3 p-5', item.status === 'new' && 'ring-2 ring-amber-300')}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold">{item.fullName}</h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{item.position}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatTimestamp(item.createdAt, i18n.language)}</p>
                  </div>
                  <div className="w-40">
                    <Select
                      label={t('applications.status')}
                      hideLabel
                      value={item.status}
                      options={applicationStatuses.map((status) => ({ value: status, label: t(`applications.statuses.${status}`) }))}
                      onChange={(event) => setStatus.mutate({ id: item.id, status: event.target.value as ApplicationStatus })}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  <a className="inline-flex items-center gap-1.5 text-teal-700 hover:underline dark:text-teal-300" href={`tel:${item.phone}`} dir="ltr">
                    <Phone className="h-4 w-4" aria-hidden />{item.phone}
                  </a>
                  {item.email ? (
                    <a className="inline-flex items-center gap-1.5 text-teal-700 hover:underline dark:text-teal-300" href={`mailto:${item.email}`} dir="ltr">
                      <Mail className="h-4 w-4" aria-hidden />{item.email}
                    </a>
                  ) : null}
                </div>
                {item.message ? <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">{item.message}</p> : null}
                <div className="flex flex-wrap justify-between gap-2">
                  <Button variant="secondary" onClick={() => void downloadCv(item)} disabled={downloading === item.id}>
                    <Download className="h-4 w-4" aria-hidden />
                    {t('applications.downloadCv')}
                  </Button>
                  <Button variant="ghost" onClick={() => setDeleting(item)} aria-label={t('common.delete')}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title={t('applications.empty')} description={t('applications.emptyBody')} />
        )}
      </QueryState>
      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('applications.deleteTitle')}
        message={t('applications.deleteMessage', { name: deleting?.fullName ?? '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id)
          setDeleting(null)
        }}
      />
    </div>
  )
}
