import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { SessionPanel } from '../../session/SessionPanel.tsx'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { usePatientDelete } from '../../../hooks/use-patient-delete.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { PatientPackage, SessionPackage } from '../../../types/package.types.ts'
import type { MedicalRecord } from '../../../types/record.types.ts'
import { isIncomplete, type Patient } from '../../../types/patient.types.ts'
import type { TreatmentPlan } from '../../../types/treatment-plan.types.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatDateTime } from '../../../utils/formatDate.ts'
import { formatPhone } from '../../../utils/formatPhone.ts'
import { packageUsage } from '../../../utils/packages.ts'
import { findName, fullName } from '../../../utils/people.ts'
import { useCan, useCanDelete, useClinicFeature, useIsClinicalRole, useMyClinicianProfile, useMyClinicRole, usePatients } from '../../../hooks/use-clinic.ts'
import { OutcomeMeasuresCard } from '../../measures/components/OutcomeMeasuresCard.tsx'
import { PatientBalanceCard } from './PatientBalanceCard.tsx'
import { PatientExportMenu } from './PatientExportMenu.tsx'
import { PatientFollowUpCard } from './PatientFollowUpCard.tsx'
import { PatientForm } from './PatientForm.tsx'
import { RiskFlagPanel } from './RiskFlagPanel.tsx'
import { VisitTypeBadge } from '../../appointments/components/VisitTypeBadge.tsx'
import { SpecialDiscountPanel } from './SpecialDiscountPanel.tsx'
import { ClinicalPhotosCard } from '../../specialty-tools/components/ClinicalPhotosCard.tsx'
import { PatientFilesCard } from '../../patient-files/components/PatientFilesCard.tsx'
import { ExaminationsCard } from '../../examinations/components/ExaminationsCard.tsx'
import { SiteScreeningsCard } from '../../screenings/SiteScreeningsCard.tsx'
import { DentalChartCard } from '../../specialty-tools/components/DentalChartCard.tsx'
import { GrowthCard } from '../../specialty-tools/components/GrowthCard.tsx'
import { VaccinesCard } from '../../specialty-tools/components/VaccinesCard.tsx'
import { EntryToolCards } from '../../specialty-tools/components/entries/EntryToolCards.tsx'
import { useSpecialtyTool } from '../../../hooks/use-specialty-tools.ts'
import { SummaryGrid } from './PatientSummary.tsx'

type PatientDetailsProps = {
  patient: Patient
  appointments: Appointment[]
  records: MedicalRecord[]
  doctors: Doctor[]
  plans?: TreatmentPlan[]
  enrollments?: PatientPackage[]
  packages: SessionPackage[]
}

export function PatientDetails({ patient, appointments, records, doctors, plans, enrollments, packages }: PatientDetailsProps) {
  const navigate = useNavigate()
  const { remove, dialog: deleteDialog } = usePatientDelete(() => navigate('/app/patients'))
  const canDelete = useCanDelete('patients')
  const canEdit = useCan('patients.edit')
  const clinical = useIsClinicalRole()
  const mentalHealthCare = useClinicFeature('mental-health-care')
  const dental = useSpecialtyTool('dental')
  const photos = useSpecialtyTool('photos')
  const growth = useSpecialtyTool('growth')
  const { t, i18n } = useTranslation()
  const [editing, setEditing] = useState(false)
  const visits = appointments.filter((item) => item.patientId === patient.id)
  const history = records.filter((item) => item.patientId === patient.id)
  const me = useMyClinicianProfile()
  const role = useMyClinicRole()
  const clinicPatients = usePatients()
  const referring = (clinicPatients.data ?? []).find((item) => item.id === patient.referredByPatientId)
  const referralDetail = patient.referralSource === 'friend' ? (referring ? fullName(referring) : '') : patient.referralDetails
  const referralText = [patient.referralSource ? t(`patients.referral.${patient.referralSource}`) : '', referralDetail].filter(Boolean).join(' · ') || '—'
  // Mirrors the API rule: a clinician on the care team (or a clinician who
  // also manages the clinic) may change the risk flag.
  const onCareTeam = Boolean(me.data) && (
    visits.some((item) => item.doctorId === me.data?.id && item.status !== 'cancelled')
    || history.some((item) => item.doctorId === me.data?.id)
  )
  const oversight = role === 'owner' || role === 'admin'
  const canEditRisk = Boolean(me.data) && (oversight || onCareTeam)
  const contact = patient.emergencyContact
  // A visit of this patient in session now: the clinician's own first.
  // The front desk sees it too, to record pulses and bill when it ends.
  const inSession = visits.filter((item) => item.status === 'in-session')
  const sessionVisit = inSession.find((item) => item.doctorId === me.data?.id) ?? inSession[0]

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
            {patient.fileNumber ? <span className="font-medium text-slate-700 dark:text-slate-200">#{patient.fileNumber}</span> : null}
            <StatusBadge status={patient.status} />
            {patient.gender ? <span>{t(`common.${patient.gender}`)}</span> : null}
            <span dir="ltr">{formatPhone(patient.phone)}</span>
            {patient.secondPhone ? <span dir="ltr">{formatPhone(patient.secondPhone)}</span> : null}
            {patient.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800 dark:bg-teal-950 dark:text-teal-200">{tag}</span>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <PatientExportMenu patients={[patient]} />
          <RecordActions onEdit={canEdit ? () => setEditing(true) : undefined} onDelete={canDelete ? () => remove(patient.id) : undefined} />
        </div>
      </div>
      <section className={cn(cardClass, 'p-4')}>
        <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-50">{t('patients.careTeam')}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ['primaryDoctor', patient.primaryDoctorId],
            ['primaryTherapist', patient.primaryTherapistId],
          ] as const).map(([key, id]) => (
            <div key={key} className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2.5 dark:border-teal-900 dark:bg-teal-950/40">
              <p className="text-xs font-medium text-teal-800 dark:text-teal-200">{t(`patients.${key}`)}</p>
              <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-50">
                {id ? findName(doctors, id) : '—'}
                {id && id === me.data?.id ? <span className="ms-2 rounded-full bg-teal-600 px-2 py-0.5 text-xs font-medium text-white">{t('patients.you')}</span> : null}
              </p>
            </div>
          ))}
        </div>
      </section>
      {sessionVisit ? <SessionPanel key={sessionVisit.id} visit={sessionVisit} records={history} packages={packages} /> : null}
      {isIncomplete(patient) ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {t('patients.incompleteNotice')}
        </p>
      ) : null}
      {patient.allergies ? (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          {t('patients.allergiesAlert', { list: patient.allergies })}
        </p>
      ) : null}
      <SpecialDiscountPanel patient={patient} canEdit={role === 'owner'} />
      {mentalHealthCare ? <RiskFlagPanel patient={patient} canEdit={canEditRisk} /> : null}
      {clinical ? <PatientFollowUpCard patientId={patient.id} records={records} appointments={appointments} doctors={doctors} /> : null}
      <SummaryGrid
        items={[
          { label: t('common.email'), value: patient.email || '—' },
          { label: t('patients.dateOfBirth'), value: patient.dateOfBirth ? formatDate(patient.dateOfBirth, i18n.language) : '—' },
          { label: t('patients.registered'), value: formatDate(patient.createdAt, i18n.language) },
          { label: t('patients.nationalId'), value: patient.nationalId || '—' },
          { label: t('patients.referralSource'), value: referralText },
          { label: t('patients.address'), value: patient.address || '—' },
          { label: t('patients.maritalStatus'), value: patient.maritalStatus ? t(`patients.marital.${patient.maritalStatus}`) : '—' },
          { label: t('patients.occupation'), value: patient.occupation || '—' },
          { label: t('patients.nationality'), value: patient.nationality || '—' },
          ...(patient.insuranceCompany || patient.insuranceNumber
            ? [{ label: t('patients.insuranceCompany'), value: [patient.insuranceCompany, patient.insuranceNumber].filter(Boolean).join(' · ') }]
            : []),
        ]}
      />
      <section className={cn(cardClass, 'p-5')}>
        <h2 className="text-base font-semibold">{t('patients.emergencyContact')}</h2>
        {contact.name || contact.phone ? (
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
            <span className="font-medium">{contact.name || '—'}</span>
            {contact.relationship ? <span className="text-slate-500"> ({contact.relationship})</span> : null}
            {contact.phone ? (
              <>
                {' · '}
                <a className="text-teal-700 hover:underline" href={`tel:${contact.phone}`} dir="ltr">{formatPhone(contact.phone)}</a>
              </>
            ) : null}
          </p>
        ) : (
          <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">{t('patients.noEmergencyContact')}</p>
        )}
      </section>
      {mentalHealthCare && (oversight || onCareTeam) ? <OutcomeMeasuresCard patient={patient} /> : null}
      {mentalHealthCare && (oversight || onCareTeam) ? (
        <ExaminationsCard patientId={patient.id} canChange={(exam) => oversight || (Boolean(me.data) && exam.doctorId === me.data?.id)} />
      ) : null}
      {oversight || onCareTeam ? <SiteScreeningsCard patientId={patient.id} /> : null}
      {/* Specialty tools hold clinical data: the same people who read the notes. */}
      {dental && (oversight || onCareTeam) ? <DentalChartCard patientId={patient.id} /> : null}
      {growth && (oversight || onCareTeam) ? <GrowthCard patientId={patient.id} /> : null}
      {growth && (oversight || onCareTeam) ? <VaccinesCard patientId={patient.id} /> : null}
      {photos && (oversight || onCareTeam) ? <ClinicalPhotosCard patientId={patient.id} /> : null}
      {oversight || onCareTeam ? <EntryToolCards patientId={patient.id} patientName={fullName(patient)} /> : null}
      {oversight || onCareTeam ? <PatientFilesCard patientId={patient.id} /> : null}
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
                  <span className="flex flex-wrap items-center justify-end gap-1.5">
                    <VisitTypeBadge type={visit.visitType} />
                    <StatusBadge status={visit.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {plans ? (
        <section className={cn(cardClass, 'p-5')}>
          <h2 className="mb-3 text-base font-semibold">{t('treatmentPlans.title')}</h2>
          {plans.length === 0 ? (
            <p className="text-sm text-slate-500">{t('treatmentPlans.noneForPatient')}</p>
          ) : (
            <ul className="space-y-2">
              {plans.map((plan) => (
                <li key={plan.id}>
                  <Link to={`/app/treatment-plans/${plan.id}`} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <span>
                      <span dir="auto" className="block text-sm font-medium">{plan.focus}</span>
                      <span className="block text-xs text-slate-500">{plan.frequency} · {formatDate(plan.reviewDate, i18n.language)}</span>
                    </span>
                    <StatusBadge status={plan.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      <PatientBalanceCard patientId={patient.id} />
      {enrollments ? (
      <section className={cn(cardClass, 'p-5')}>
        <h2 className="mb-3 text-base font-semibold">{t('packages.enrollments')}</h2>
        {enrollments.length === 0 ? (
          <p className="text-sm text-slate-500">{t('packages.noneForPatient')}</p>
        ) : (
          <ul className="space-y-2">
            {enrollments.map((item) => {
              const pack = packages.find((entry) => entry.id === item.packageId)
              return (
                <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2">
                  <span>
                    <span className="block text-sm font-medium">{pack?.name}</span>
                    <span className="block text-xs text-slate-500">{packageUsage(t, item, i18n.language)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    {item.invoiceId ? <Link className="text-sm font-medium text-teal-700" to={`/app/billing/${item.invoiceId}`}>{t('packages.openInvoice')}</Link> : null}
                    <StatusBadge status={item.status} />
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      ) : null}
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
      <Modal wide open={editing} title={t('patients.edit')} onClose={() => setEditing(false)}>
        {editing ? <PatientForm key={patient.id} patient={patient} onCancel={() => setEditing(false)} onSaved={() => setEditing(false)} /> : null}
      </Modal>
      {deleteDialog}
    </div>
  )
}
