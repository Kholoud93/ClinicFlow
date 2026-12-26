import { useTranslation } from 'react-i18next'
import { DataTable, MobileCards, THead, Th } from '../../../components/ui/Table.tsx'
import type { Patient } from '../../../types/patient.types.ts'
import { useAgeInsteadOfBirth } from '../../../hooks/use-specialty-tools.ts'
import { useAppointments } from '../../../hooks/use-clinic.ts'
import { PatientCard, PatientRow } from './PatientRow.tsx'

type PatientsTableProps = {
  patients: Patient[]
  onEdit?: (patient: Patient) => void
  onDelete?: (patient: Patient) => void
  selected?: Set<string>
  onSelect?: (patient: Patient) => void
  /** Ticks or clears every patient on the page. */
  onSelectPage?: (checked: boolean) => void
}

export function PatientsTable({ patients, onEdit, onDelete, selected, onSelect, onSelectPage }: PatientsTableProps) {
  const { t } = useTranslation()
  const byAge = useAgeInsteadOfBirth()
  const appointments = useAppointments()
  // The latest booking of each patient, shown for inactive patients.
  const lastBooked = new Map<string, string>()
  for (const item of appointments.data ?? []) {
    const seen = lastBooked.get(item.patientId)
    if (!seen || item.date > seen) lastBooked.set(item.patientId, item.date)
  }

  return (
    <>
      <DataTable>
        <THead>
          <tr>
            {onSelect ? (
              <Th>
                <input
                  type="checkbox"
                  className="size-4"
                  aria-label={t('patients.export.selectPage')}
                  checked={patients.length > 0 && patients.every((patient) => selected?.has(patient.id))}
                  onChange={(event) => onSelectPage?.(event.target.checked)}
                />
              </Th>
            ) : null}
            <Th>{t('common.name')}</Th>
            <Th>{t('common.phone')}</Th>
            <Th>{t('common.email')}</Th>
            <Th>{t(byAge ? 'patients.age' : 'patients.dateOfBirth')}</Th>
            <Th>{t('common.status')}</Th>
            <Th>{t('common.actions')}</Th>
          </tr>
        </THead>
        <tbody>
          {patients.map((patient) => (
            <PatientRow key={patient.id} patient={patient} onEdit={onEdit} onDelete={onDelete} selected={selected?.has(patient.id)} onSelect={onSelect} lastBooked={lastBooked.get(patient.id)} />
          ))}
        </tbody>
      </DataTable>
      <MobileCards>
        {patients.map((patient) => (
          <PatientCard key={patient.id} patient={patient} onEdit={onEdit} onDelete={onDelete} selected={selected?.has(patient.id)} onSelect={onSelect} lastBooked={lastBooked.get(patient.id)} />
        ))}
      </MobileCards>
    </>
  )
}
