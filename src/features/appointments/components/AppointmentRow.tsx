import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../../components/ui/Badge.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { RecordCard, Td } from '../../../components/ui/Table.tsx'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { ClinicService } from '../../../types/catalog.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { contentText } from '../../../utils/content.ts'
import { findName } from '../../../utils/people.ts'
import { RiskFlagBadge } from '../../patients/components/RiskFlagBadge.tsx'
import { AppointmentStatusBadge } from './AppointmentStatusBadge.tsx'
import { VisitTypeBadge } from './VisitTypeBadge.tsx'
import { visitWhen } from '../../../utils/visit-when.ts'

type AppointmentRowProps = {
  appointment: Appointment
  patients: Patient[]
  doctors: Doctor[]
  services: ClinicService[]
  onEdit?: (appointment: Appointment) => void
  onDelete?: (appointment: Appointment) => void
  showDoctor?: boolean
}

export function AppointmentRow({ appointment, patients, doctors, services, onEdit, onDelete, showDoctor = true }: AppointmentRowProps) {
  const { t, i18n } = useTranslation()
  const service = services.find((item) => item.id === appointment.serviceId)

  return (
    <tr className="border-b border-slate-100 last:border-0 dark:border-slate-800">
      <Td className="font-medium text-slate-900 dark:text-slate-50">
        <span className="flex flex-wrap items-center gap-2">
          {findName(patients, appointment.patientId)}
          <RiskFlagBadge level={patients.find((item) => item.id === appointment.patientId)?.riskFlag.level ?? 'none'} compact />
        </span>
      </Td>
      {showDoctor ? <Td>{findName(doctors, appointment.doctorId)}</Td> : null}
      <Td>{service ? contentText(t, service.nameKey, service.name) : ''}</Td>
      <Td>
        <span className="flex flex-wrap items-center gap-2 whitespace-nowrap">
          {visitWhen(t, appointment, i18n.language)}
          <VisitTypeBadge type={appointment.visitType} />
          {appointment.mode === 'online' ? <Badge tone="info">{t('appointments.modes.online')}</Badge> : null}
        </span>
      </Td>
      <Td><AppointmentStatusBadge status={appointment.status} /></Td>
      <Td><AppointmentStatusBadge status={appointment.source} /></Td>
      <Td>
        <div className="flex items-center gap-2">
          <Link to={`/app/appointments/${appointment.id}`} className="text-sm font-medium text-teal-700">{t('common.view')}</Link>
          <RecordActions onEdit={onEdit ? () => onEdit(appointment) : undefined} onDelete={onDelete ? () => onDelete(appointment) : undefined} />
        </div>
      </Td>
    </tr>
  )
}

export function AppointmentCard(props: AppointmentRowProps) {
  const { t, i18n } = useTranslation()
  const { appointment, patients, doctors, onEdit, onDelete, showDoctor = true } = props

  return (
    <RecordCard
      title={findName(patients, appointment.patientId)}
      meta={
        <>
          {showDoctor ? <p>{findName(doctors, appointment.doctorId)}</p> : null}
          <p>{visitWhen(t, appointment, i18n.language)}</p>
          <span className="flex flex-wrap gap-2">
            <AppointmentStatusBadge status={appointment.status} />
            <VisitTypeBadge type={appointment.visitType} />
            {appointment.mode === 'online' ? <Badge tone="info">{t('appointments.modes.online')}</Badge> : null}
          </span>
        </>
      }
      action={
        <div className="flex flex-col items-end gap-2">
          <Link to={`/app/appointments/${appointment.id}`} className="text-sm font-medium text-teal-700">{t('common.view')}</Link>
          <RecordActions onEdit={onEdit ? () => onEdit(appointment) : undefined} onDelete={onDelete ? () => onDelete(appointment) : undefined} />
        </div>
      }
    />
  )
}
