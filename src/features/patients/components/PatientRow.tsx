import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { RecordCard, Td } from '../../../components/ui/Table.tsx'
import type { Patient } from '../../../types/patient.types.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { formatPhone } from '../../../utils/formatPhone.ts'
import { fullName } from '../../../utils/people.ts'
import { ageFromBirth } from '../../../utils/age.ts'
import { useAgeInsteadOfBirth } from '../../../hooks/use-specialty-tools.ts'
import type { TFunction } from 'i18next'
import { IncompleteBadge } from './IncompleteBadge.tsx'
import { RiskFlagBadge } from './RiskFlagBadge.tsx'
import { SpecialDiscountBadge } from './SpecialDiscountPanel.tsx'

type PatientRowProps = {
  patient: Patient
  onEdit?: (patient: Patient) => void
  onDelete?: (patient: Patient) => void
  /** When given, a tick box picks the patient (e.g. for export). */
  selected?: boolean
  onSelect?: (patient: Patient) => void
  /** The date of the patient's latest booking. */
  lastBooked?: string
}

function SelectBox({ patient, selected, onSelect }: Pick<PatientRowProps, 'patient' | 'selected' | 'onSelect'>) {
  const { t } = useTranslation()
  if (!onSelect) return null
  return (
    <input
      type="checkbox"
      className="size-4"
      aria-label={t('patients.export.select', { name: fullName(patient) })}
      checked={Boolean(selected)}
      onChange={() => onSelect(patient)}
    />
  )
}

/** When an inactive patient last booked. */
function LastBooked({ patient, date }: { patient: Patient; date?: string }) {
  const { t, i18n } = useTranslation()
  if (patient.status !== 'inactive') return null
  return <span className="block text-xs text-slate-500">{t('patients.lastBooked', { date: date ? formatDate(date, i18n.language) : '—' })}</span>
}

/** The birth date, or the age where the clinic asks ages (aesthetic clinics). */
function birthOrAge(patient: Patient, byAge: boolean, t: TFunction, language: string) {
  if (!patient.dateOfBirth) return <IncompleteBadge />
  return byAge ? t('patients.ageYears', { count: ageFromBirth(patient.dateOfBirth) ?? 0 }) : formatDate(patient.dateOfBirth, language)
}

export function PatientRow({ patient, onEdit, onDelete, selected, onSelect, lastBooked }: PatientRowProps) {
  const { t, i18n } = useTranslation()
  const byAge = useAgeInsteadOfBirth()
  const name = fullName(patient)

  return (
    <tr className="border-b border-slate-100 last:border-0 dark:border-slate-800">
      {onSelect ? (
        <Td className="w-8">
          <SelectBox patient={patient} selected={selected} onSelect={onSelect} />
        </Td>
      ) : null}
      <Td className="font-medium text-slate-900 dark:text-slate-50">
        <span className="flex flex-wrap items-center gap-2">
          {patient.fileNumber ? <span className="text-xs font-normal text-slate-500">#{patient.fileNumber}</span> : null}
          {name}
          <RiskFlagBadge level={patient.riskFlag.level} compact />
          <SpecialDiscountBadge discount={patient.specialDiscount} />
        </span>
      </Td>
      <Td>{formatPhone(patient.phone)}</Td>
      <Td>{patient.email}</Td>
      <Td>{birthOrAge(patient, byAge, t, i18n.language)}</Td>
      <Td>
        <StatusBadge status={patient.status} />
        <LastBooked patient={patient} date={lastBooked} />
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

export function PatientCard({ patient, onEdit, onDelete, selected, onSelect, lastBooked }: PatientRowProps) {
  const { t, i18n } = useTranslation()
  const byAge = useAgeInsteadOfBirth()

  return (
    <RecordCard
      title={
        <span className="flex items-center gap-2">
          <SelectBox patient={patient} selected={selected} onSelect={onSelect} />
          {patient.fileNumber ? `#${patient.fileNumber} · ${fullName(patient)}` : fullName(patient)}
        </span>
      }
      meta={
        <>
          <p>{formatPhone(patient.phone)}</p>
          <p>{birthOrAge(patient, byAge, t, i18n.language)}</p>
          <span className="flex flex-wrap gap-2">
            <StatusBadge status={patient.status} />
            <RiskFlagBadge level={patient.riskFlag.level} compact />
          <SpecialDiscountBadge discount={patient.specialDiscount} />
          </span>
          <LastBooked patient={patient} date={lastBooked} />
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
