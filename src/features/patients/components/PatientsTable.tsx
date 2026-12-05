import { useTranslation } from 'react-i18next'
import { DataTable, MobileCards, THead, Th } from '../../../components/ui/Table.tsx'
import type { Patient } from '../../../types/patient.types.ts'
import { PatientCard, PatientRow } from './PatientRow.tsx'

type PatientsTableProps = {
  patients: Patient[]
  onEdit?: (patient: Patient) => void
  onDelete?: (patient: Patient) => void
}

export function PatientsTable({ patients, onEdit, onDelete }: PatientsTableProps) {
  const { t } = useTranslation()

  return (
    <>
      <DataTable>
        <THead>
          <tr>
            <Th>{t('common.name')}</Th>
            <Th>{t('common.phone')}</Th>
            <Th>{t('common.email')}</Th>
            <Th>{t('patients.dateOfBirth')}</Th>
            <Th>{t('common.status')}</Th>
            <Th>{t('common.actions')}</Th>
          </tr>
        </THead>
        <tbody>
          {patients.map((patient) => (
            <PatientRow key={patient.id} patient={patient} onEdit={onEdit} onDelete={onDelete} />
          ))}
        </tbody>
      </DataTable>
      <MobileCards>
        {patients.map((patient) => (
          <PatientCard key={patient.id} patient={patient} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </MobileCards>
    </>
  )
}
