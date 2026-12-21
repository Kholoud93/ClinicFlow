import { useTranslation } from 'react-i18next'
import { DataTable, MobileCards, THead, Th } from '../../../components/ui/Table.tsx'
import { useSeesOwnOnly } from '../../../hooks/use-clinic.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { ClinicService } from '../../../types/catalog.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { AppointmentCard, AppointmentRow } from './AppointmentRow.tsx'

type AppointmentsTableProps = {
  appointments: Appointment[]
  patients: Patient[]
  doctors: Doctor[]
  services: ClinicService[]
  onEdit?: (appointment: Appointment) => void
  onDelete?: (appointment: Appointment) => void
}

export function AppointmentsTable(props: AppointmentsTableProps) {
  const { t } = useTranslation()
  // A clinician's list holds only their own visits: their name on every row says nothing.
  const showDoctor = !useSeesOwnOnly()

  return (
    <>
      <DataTable>
        <THead>
          <tr>
            <Th>{t('common.patient')}</Th>
            {showDoctor ? <Th>{t('common.doctor')}</Th> : null}
            <Th>{t('common.service')}</Th>
            <Th>{t('common.date')}</Th>
            <Th>{t('common.status')}</Th>
            <Th>{t('common.source')}</Th>
            <Th>{t('common.actions')}</Th>
          </tr>
        </THead>
        <tbody>
          {props.appointments.map((appointment) => (
            <AppointmentRow key={appointment.id} {...props} appointment={appointment} showDoctor={showDoctor} />
          ))}
        </tbody>
      </DataTable>
      <MobileCards>
        {props.appointments.map((appointment) => (
          <AppointmentCard key={appointment.id} {...props} appointment={appointment} showDoctor={showDoctor} />
        ))}
      </MobileCards>
    </>
  )
}
