import { formatTime } from '../../../utils/formatDate.ts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useDoctor, useServices, useSpecialties } from '../../../hooks/use-clinic.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { servicePriceLabel } from '../../../utils/service-price.ts'
import { fullName } from '../../../utils/people.ts'
import { DoctorForm } from '../components/DoctorForm.tsx'

const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

export function DoctorDetailsPage() {
  const navigate = useNavigate()
  const remove = useRecordDelete(() => navigate('/app/doctors'))
  const { t, i18n } = useTranslation()
  const { doctorId = '' } = useParams()
  const doctor = useDoctor(doctorId)
  const specialties = useSpecialties()
  const services = useServices()
  const [editing, setEditing] = useState(false)
  const current = doctor.data
  const specialtyNames = (specialties.data ?? [])
    .filter((item) => current?.specialtyIds.includes(item.id))
    .map((item) => contentText(t, item.nameKey, item.name))
    .join(' · ')

  return (
    <QueryState isLoading={doctor.isLoading || specialties.isLoading || services.isLoading} isError={doctor.isError} onRetry={() => void doctor.refetch()}>
      {current ? (
        <div className="space-y-6">
          <Breadcrumbs items={[{ label: t('nav.doctors'), to: '/app/doctors' }, { label: fullName(current) }]} />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold">{fullName(current)}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={current.status} />
                <span className="text-sm text-slate-500">{specialtyNames}</span>
              </div>
            </div>
            <RecordActions onEdit={() => setEditing(true)} onDelete={() => remove(`/doctors/${current.id}`)} />
          </div>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="text-base font-semibold">{t('doctors.bio')}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{contentText(t, current.bioKey, current.bio)}</p>
            <p className="mt-4 text-sm">{current.email}</p>
            <p className="text-sm text-slate-500">{current.phone}</p>
          </section>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('doctors.services')}</h2>
            <ul className="space-y-2">
              {(services.data ?? []).filter((service) => current.serviceIds.includes(service.id)).map((service) => (
                <li key={service.id} className="flex items-center justify-between gap-3 text-sm">
                  <span>{contentText(t, service.nameKey, service.name)}</span>
                  <span>{servicePriceLabel(t, service, i18n.language)} · {t('common.minutes', { count: service.durationMinutes })}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className={cn(cardClass, 'p-5')}>
            <h2 className="mb-3 text-base font-semibold">{t('common.hours')}</h2>
            <ul className="space-y-2 text-sm">
              {current.workingHours.map((item) => (
                <li key={item.day} className="flex justify-between gap-3">
                  <span>{t(`days.${dayKeys[item.day]}`)}</span>
                  <span>{item.enabled ? `${formatTime(item.start, i18n.language)} – ${formatTime(item.end, i18n.language)}` : t('common.closed')}</span>
                </li>
              ))}
            </ul>
          </section>
          <Modal wide open={editing} title={t('doctors.edit')} onClose={() => setEditing(false)}>
            {editing ? (
              <DoctorForm
                doctor={current}
                specialties={specialties.data ?? []}
                services={services.data ?? []}
                onCancel={() => setEditing(false)}
                onSaved={() => setEditing(false)}
              />
            ) : null}
          </Modal>
        </div>
      ) : (
        <EmptyState title={t('doctors.notFound')} description={t('doctors.notFoundDescription')} />
      )}
    </QueryState>
  )
}
