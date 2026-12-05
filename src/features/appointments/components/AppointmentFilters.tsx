import { useTranslation } from 'react-i18next'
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

  return (
    <div className="mb-4 grid gap-3 md:grid-cols-3">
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
      <Select
        label={t('appointments.doctorFilter')}
        hideLabel
        value={doctorId}
        options={[{ value: 'all', label: t('common.all') }, ...doctors.map((doctor) => ({ value: doctor.id, label: fullName(doctor) }))]}
        onChange={(event) => onDoctor(event.target.value)}
      />
      <label className="text-sm">
        <span className="sr-only">{t('appointments.dateFilter')}</span>
        <input
          type="date"
          value={date}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
          onChange={(event) => onDate(event.target.value)}
        />
      </label>
    </div>
  )
}
