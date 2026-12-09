import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import {
  useAdminClinic,
  useCreatePlatformClinic,
  useUpdatePlatformClinic,
} from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { PlatformClinicFormValues } from '../../../types/platform.types.ts'
import { ClinicForm } from '../components/ClinicForm.tsx'
import { WelcomeMessage } from '../components/WelcomeMessage.tsx'

export function ClinicCreatePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const create = useCreatePlatformClinic()
  const [errorMessage, setErrorMessage] = useState('')
  const [welcome, setWelcome] = useState<null | {
    id: string; clinicName: string; ownerName: string; email: string; phone: string; password?: string; slug: string
  }>(null)

  function onSubmit(values: PlatformClinicFormValues) {
    setErrorMessage('')
    create.mutate(values, {
      onSuccess: (data) => {
        toast.success(t('admin.clinicCreated'))
        setWelcome({
          id: data.clinic.id,
          clinicName: data.clinic.name,
          ownerName: data.owner?.fullName ?? values.ownerFullName,
          email: data.owner?.email ?? values.ownerEmail,
          phone: data.owner?.phone ?? values.ownerPhone,
          password: values.reuseExistingOwner ? undefined : values.ownerPassword,
          slug: data.clinic.slug,
        })
      },
      onError: (error) => {
        setErrorMessage(getApiErrorMessage(error, t('admin.createFailed')))
      },
    })
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: t('nav.clinics'), to: '/admin/clinics' }, { label: t('admin.addClinic') }]} />
      <div>
        <h1 className="text-2xl font-semibold">{t('admin.addClinic')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('admin.addClinicDescription')}</p>
      </div>
      <ClinicForm
        mode="create"
        pending={create.isPending}
        errorMessage={errorMessage}
        onSubmit={onSubmit}
        onCancel={() => navigate('/admin/clinics')}
      />
      {welcome ? (
        <WelcomeMessage
          open
          title={t('admin.welcome.title')}
          {...welcome}
          onClose={() => navigate(`/admin/clinics/${welcome.id}`)}
        />
      ) : null}
    </div>
  )
}

export function ClinicEditPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { clinicId = '' } = useParams()
  const query = useAdminClinic(clinicId)
  const update = useUpdatePlatformClinic()
  const [errorMessage, setErrorMessage] = useState('')

  function onSubmit(values: PlatformClinicFormValues) {
    setErrorMessage('')
    update.mutate(
      { id: clinicId, values },
      {
        onSuccess: () => {
          toast.success(t('admin.clinicUpdated'))
          navigate(`/admin/clinics/${clinicId}`)
        },
        onError: (error) => {
          setErrorMessage(getApiErrorMessage(error, t('admin.updateFailed')))
        },
      },
    )
  }

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
      {query.data ? (
        <div className="space-y-6">
          <Breadcrumbs
            items={[
              { label: t('nav.clinics'), to: '/admin/clinics' },
              { label: query.data.clinic.name, to: `/admin/clinics/${clinicId}` },
              { label: t('common.edit') },
            ]}
          />
          <div>
            <h1 className="text-2xl font-semibold">{t('admin.editClinic')}</h1>
            <p className="mt-1 text-sm text-slate-500">{t('admin.editClinicDescription')}</p>
          </div>
          <ClinicForm
            mode="edit"
            initial={query.data}
            pending={update.isPending}
            errorMessage={errorMessage}
            onSubmit={onSubmit}
            onCancel={() => navigate(`/admin/clinics/${clinicId}`)}
          />
        </div>
      ) : (
        <EmptyState title={t('admin.notFound')} description={t('admin.notFoundDescription')} />
      )}
    </QueryState>
  )
}
