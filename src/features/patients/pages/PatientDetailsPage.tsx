import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { useAppointments, useClinicFeature, useDoctors, usePackages, usePatient, usePatientPackages, usePatientRecords, useTreatmentPlans } from '../../../hooks/use-clinic.ts'
import { PatientDetails } from '../components/PatientDetails.tsx'

export function PatientDetailsPage() {
  const { t } = useTranslation()
  const { patientId = '' } = useParams()
  const patient = usePatient(patientId)
  const appointments = useAppointments()
  const records = usePatientRecords(patientId)
  const doctors = useDoctors()
  const plans = useTreatmentPlans(patientId)
  const enrollments = usePatientPackages(patientId)
  const packages = usePackages()
  const packageFeature = useClinicFeature('packages')
  const isLoading = patient.isLoading || appointments.isLoading || records.isLoading || doctors.isLoading || (packageFeature && (enrollments.isLoading || packages.isLoading))
  const isError = patient.isError || appointments.isError || records.isError || doctors.isError || (packageFeature && (enrollments.isError || packages.isError))

  return (
    <QueryState
      isLoading={isLoading}
      isError={isError}
      onRetry={() => {
        void patient.refetch()
        void appointments.refetch()
        void records.refetch()
        void doctors.refetch()
      }}
    >
      {patient.data ? (
        <PatientDetails
          patient={patient.data}
          appointments={appointments.data ?? []}
          records={records.data ?? []}
          doctors={doctors.data ?? []}
          plans={plans.isSuccess ? plans.data.filter((item) => item.patientId === patientId) : undefined}
          enrollments={packageFeature ? (enrollments.data ?? []).filter((item) => item.patientId === patientId) : undefined}
          packages={packages.data ?? []}
        />
      ) : (
        <EmptyState title={t('patients.notFound')} description={t('patients.notFoundDescription')} />
      )}
    </QueryState>
  )
}
