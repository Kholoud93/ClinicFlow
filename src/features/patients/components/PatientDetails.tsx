import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { MedicalRecord } from '../../../types/record.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatDateTime } from '../../../utils/formatDate.ts'
import { formatPhone } from '../../../utils/formatPhone.ts'
import { findName, fullName } from '../../../utils/people.ts'
import { PatientForm } from './PatientForm.tsx'
import { SummaryGrid } from './PatientSummary.tsx'

type PatientDetailsProps = {
  patient: Patient
  appointments: Appointment[]
  records: MedicalRecord[]
  doctors: Doctor[]
}

export function PatientDetails({ patient, appointments, records, doctors }: PatientDetailsProps) {
  const { t, i18n } = useTranslation()
  const [editing, setEditing] = useState(false)
  const visits = appointments.filter((item) => item.patientId === patient.id)
  const history = records.filter((item) => item.patientId === patient.id)

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t('nav.patients'), to: '/app/patients' },
          { label: fullName(patient) },
        ]}
      />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{fullName(patient)}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <StatusBadge status={patient.status} />
            <span>{t(`common.${patient.gender}`)}</span>
            <span>{formatPhone(patient.phone)}</span>
          </div>
        </div>
        <Button onClick={() => setEditing(true)}>{t('common.edit')}</Button>
      </div>
      <SummaryGrid
        items={[
          { label: t('common.email'), value: patient.email },
          { label: t('patients.dateOfBirth'), value: formatDate(patient.dateOfBirth, i18n.language) },
          { label: t('patients.registered'), value: formatDate(patient.createdAt, i18n.language) },
        ]}
      />
      <section className={cn(cardClass, 'p-5')}>
        <h2 className="text-base font-semibold">{t('common.notes')}</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {contentText(t, patient.notesKey, patient.notes) || t('patients.noHistory')}
        </p>
      </section>
      <section className={cn(cardClass, 'p-5')}>
        <h2 className="mb-3 text-base font-semibold">{t('patients.visits')}</h2>
        {visits.length === 0 ? (
          <p className="text-sm text-slate-500">{t('patients.noAppointments')}</p>
        ) : (
          <ul className="space-y-2">
            {visits.map((visit) => (
              <li key={visit.id}>
                <Link to={`/app/appointments/${visit.id}`} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <span>
                    <span className="block text-sm font-medium">{findName(doctors, visit.doctorId)}</span>
                    <span className="block text-xs text-slate-500">{formatDateTime(visit.date, visit.time, i18n.language)}</span>
                  </span>
                  <StatusBadge status={visit.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={cn(cardClass, 'p-5')}>
        <h2 className="mb-3 text-base font-semibold">{t('patients.history')}</h2>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">{t('patients.noHistory')}</p>
        ) : (
          <ul className="space-y-3">
            {history.map((record) => (
              <li key={record.id}>
                <Link to={`/app/records/${record.id}`} className="block rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <span className="block text-sm font-medium">{contentText(t, record.diagnosisKey, record.diagnosis)}</span>
                  <span className="block text-xs text-slate-500">
                    {formatDate(record.date, i18n.language)} · {findName(doctors, record.doctorId)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Modal open={editing} title={t('patients.edit')} onClose={() => setEditing(false)}>
        {editing ? <PatientForm key={patient.id} patient={patient} onCancel={() => setEditing(false)} onSaved={() => setEditing(false)} /> : null}
      </Modal>
    </div>
  )
}
