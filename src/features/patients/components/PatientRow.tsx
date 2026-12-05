import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { RecordCard, Td } from '../../../components/ui/Table.tsx'
import type { Patient } from '../../../types/patient.types.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { formatPhone } from '../../../utils/formatPhone.ts'
import { fullName } from '../../../utils/people.ts'
import { IncompleteBadge } from './IncompleteBadge.tsx'
import { RiskFlagBadge } from './RiskFlagBadge.tsx'

type PatientRowProps = {
  patient: Patient
  onEdit?: (patient: Patient) => void
  onDelete?: (patient: Patient) => void
}

export function PatientRow({ patient, onEdit, onDelete }: PatientRowProps) {
  const { t, i18n } = useTranslation()
  const name = fullName(patient)

  return (
    <tr className="border-b border-slate-100 last:border-0 dark:border-slate-800">
      <Td className="font-medium text-slate-900 dark:text-slate-50">
        <span className="flex flex-wrap items-center gap-2">
          {patient.fileNumber ? <span className="text-xs font-normal text-slate-500">#{patient.fileNumber}</span> : null}
          {name}
          <RiskFlagBadge level={patient.riskFlag.level} compact />
        </span>
      </Td>
      <Td>{formatPhone(patient.phone)}</Td>
      <Td>{patient.email}</Td>
      <Td>{patient.dateOfBirth ? formatDate(patient.dateOfBirth, i18n.language) : <IncompleteBadge />}</Td>
      <Td>
        <StatusBadge status={patient.status} />
      </Td>
      <Td>
        <div className="flex items-center gap-2">
          <Link to={`/app/patients/${patient.id}`} className="text-sm font-medium text-teal-700">
            {t('common.view')}
          </Link>
          <RecordActions onEdit={onEdit ? () => onEdit(patient) : undefined} onDelete={onDelete ? () => onDelete(patient) : undefined} />
        </div>
      </Td>
    </tr>
  )
}

export function PatientCard({ patient, onEdit, onDelete }: PatientRowProps) {
  const { t, i18n } = useTranslation()

  return (
    <RecordCard
      title={patient.fileNumber ? `#${patient.fileNumber} · ${fullName(patient)}` : fullName(patient)}
      meta={
        <>
          <p>{formatPhone(patient.phone)}</p>
          <p>{patient.dateOfBirth ? formatDate(patient.dateOfBirth, i18n.language) : <IncompleteBadge />}</p>
          <span className="flex flex-wrap gap-2">
            <StatusBadge status={patient.status} />
            <RiskFlagBadge level={patient.riskFlag.level} compact />
          </span>
        </>
      }
      action={
        <div className="flex flex-col items-end gap-2">
          <Link to={`/app/patients/${patient.id}`} className="text-sm font-medium text-teal-700">
            {t('common.view')}
          </Link>
          <RecordActions onEdit={onEdit ? () => onEdit(patient) : undefined} onDelete={onDelete ? () => onDelete(patient) : undefined} />
        </div>
      }
    />
  )
}
