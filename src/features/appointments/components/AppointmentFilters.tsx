import { useTranslation } from 'react-i18next'
import { useSeesOwnOnly } from '../../../hooks/use-clinic.ts'
import { cn } from '../../../utils/cn.ts'
import { DateField } from '../../../components/ui/DateField.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import type { Doctor } from '../../../types/doctor.types.ts'
import { appointmentStatuses } from '../../../types/appointment.types.ts'
import { fullName } from '../../../utils/people.ts'

type AppointmentFiltersProps = {
  status: string
  doctorId: string
  date: string
  doctors: Doctor[]
  onStatus: (value: string) => void
  onDoctor: (value: string) => void
  onDate: (value: string) => void
}

export function AppointmentFilters({ status, doctorId, date, doctors, onStatus, onDoctor, onDate }: AppointmentFiltersProps) {
  const { t } = useTranslation()
  // A clinician only ever sees their own appointments.
  const ownOnly = useSeesOwnOnly()

  return (
    <div className={cn('mb-4 grid gap-3', ownOnly ? 'md:grid-cols-2' : 'md:grid-cols-3')}>
      <Select
        label={t('common.status')}
        hideLabel
        value={status}
        options={[
          { value: 'all', label: t('common.all') },
          ...appointmentStatuses.map((item) => ({ value: item, label: t(`status.${item}`) })),
        ]}
        onChange={(event) => onStatus(event.target.value)}
      />
      {ownOnly ? null : <Select
        label={t('appointments.doctorFilter')}
        hideLabel
        value={doctorId}
        options={[{ value: 'all', label: t('common.all') }, ...doctors.map((doctor) => ({ value: doctor.id, label: fullName(doctor) }))]}
        onChange={(event) => onDoctor(event.target.value)}
      />}
      <DateField
        aria-label={t('appointments.dateFilter')}
        value={date}
        onChange={(event) => onDate(event.target.value)}
      />
    </div>
  )
}
