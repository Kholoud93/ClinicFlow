import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useCurrentClinic } from '../hooks/use-clinic.ts'
import { clinicTypeProfile, type ClinicFeature } from '../types/clinic-type.ts'
import { useAuth } from '../features/auth/use-auth.ts'
import { ForgotPasswordPage } from '../features/auth/pages/ForgotPasswordPage.tsx'
import { LoginPage } from '../features/auth/pages/LoginPage.tsx'
import { ResetPasswordPage } from '../features/auth/pages/ResetPasswordPage.tsx'
import { AuditLogPage } from '../features/audit-log/pages/AuditLogPage.tsx'
import { BookingPage } from '../features/booking/pages/BookingPage.tsx'
import { PublicMeasurePage } from '../features/measures/pages/PublicMeasurePage.tsx'
import { AppointmentDetailsPage } from '../features/appointments/pages/AppointmentDetailsPage.tsx'
import { AppointmentsPage } from '../features/appointments/pages/AppointmentsPage.tsx'
import { InvoiceDetailsPage } from '../features/billing/pages/InvoiceDetailsPage.tsx'
import { BillingPage } from '../features/billing/pages/BillingPage.tsx'
import { DashboardPage } from '../features/dashboard/pages/DashboardPage.tsx'
import { DoctorDetailsPage } from '../features/doctors/pages/DoctorDetailsPage.tsx'
import { DoctorsPage } from '../features/doctors/pages/DoctorsPage.tsx'
import { RecordDetailsPage } from '../features/medical-records/pages/RecordDetailsPage.tsx'
import { RecordsPage } from '../features/medical-records/pages/RecordsPage.tsx'
import { PackagesPage } from '../features/packages/pages/PackagesPage.tsx'
import { ContractsPage } from '../features/contracts/pages/ContractsPage.tsx'
import { PrescriptionDetailsPage } from '../features/prescriptions/pages/PrescriptionDetailsPage.tsx'
import { TreatmentPlanDetailsPage } from '../features/treatment-plans/pages/TreatmentPlanDetailsPage.tsx'
import { TreatmentPlansPage } from '../features/treatment-plans/pages/TreatmentPlansPage.tsx'
import { PrescriptionsPage } from '../features/prescriptions/pages/PrescriptionsPage.tsx'
import { NotFoundPage } from '../features/not-found/NotFoundPage.tsx'
import { LegalPage } from '../features/legal/LegalPage.tsx'
import { PatientDetailsPage } from '../features/patients/pages/PatientDetailsPage.tsx'
import { DoctorImportPage } from '../features/doctors/pages/DoctorImportPage.tsx'
import { PatientImportPage } from '../features/patients/pages/PatientImportPage.tsx'
import { PatientsPage } from '../features/patients/pages/PatientsPage.tsx'
import { RecordImportPage } from '../features/patients/pages/RecordImportPage.tsx'
import { AdminOverviewPage } from '../features/platform-admin/pages/AdminOverviewPage.tsx'
import { ClinicDetailsPage } from '../features/platform-admin/pages/ClinicDetailsPage.tsx'
import { ClinicCreatePage, ClinicEditPage } from '../features/platform-admin/pages/ClinicFormPage.tsx'
import { ClinicsPage } from '../features/platform-admin/pages/ClinicsPage.tsx'
import { SubscriptionsPage } from '../features/platform-admin/pages/SubscriptionsPage.tsx'
import { ActivityLogPage } from '../features/platform-admin/pages/ActivityLogPage.tsx'
import { CollectionsPage } from '../features/platform-admin/pages/CollectionsPage.tsx'
import { FinancePage } from '../features/finance/pages/FinancePage.tsx'
import { CashDrawerPage } from '../features/cash-drawer/pages/CashDrawerPage.tsx'
import { ReportsPage } from '../features/reports/pages/ReportsPage.tsx'
import { ServicesPage } from '../features/services/pages/ServicesPage.tsx'
import { SettingsPage } from '../features/settings/pages/SettingsPage.tsx'
import { SpecialtiesPage } from '../features/specialties/pages/SpecialtiesPage.tsx'
import { StaffPage } from '../features/staff/pages/StaffPage.tsx'
import { AdminLayout } from '../layouts/AdminLayout.tsx'
import { AuthLayout } from '../layouts/AuthLayout.tsx'
import { DashboardLayout } from '../layouts/DashboardLayout.tsx'
import type { SessionRole } from '../types/common.types.ts'
import { QueueScreenPage } from '../features/portal/pages/QueueScreenPage.tsx'
import { PatientVisitPage } from '../features/portal/pages/PatientVisitPage.tsx'
import { LandingPage } from '../features/landing/pages/LandingPage.tsx'

function HomePage() {
  const { session } = useAuth()
  if (!session) return <LandingPage />
  return <Navigate to={session.role === 'platform' ? '/admin' : '/app'} replace />
}

function RequireFeature({ feature }: { feature: ClinicFeature }) {
  const clinic = useCurrentClinic()
  if (!clinic.data) return null
  if (!clinicTypeProfile(clinic.data.type).features.includes(feature)) {
    return <Navigate to="/app" replace />
  }
  return <Outlet />
}

function RequireAuth({ role }: { role: SessionRole }) {
  const { session } = useAuth()
  const location = useLocation()

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (session.role !== role) {
    return <Navigate to={session.role === 'platform' ? '/admin' : '/app'} replace />
  }

  return <Outlet />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>
      <Route path="/book/:clinicSlug" element={<BookingPage />} />
      <Route path="/q/:token" element={<PublicMeasurePage />} />
      <Route path="/queue/:token" element={<QueueScreenPage />} />
      <Route path="/v/:token" element={<PatientVisitPage />} />
      <Route path="/privacy" element={<LegalPage kind="privacy" />} />
      <Route path="/terms" element={<LegalPage kind="terms" />} />
      <Route element={<RequireAuth role="clinic" />}>
        <Route path="/app" element={<DashboardLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="patients" element={<PatientsPage />} />
          <Route path="patients/import" element={<PatientImportPage />} />
          <Route path="patients/import-records" element={<RecordImportPage />} />
          <Route path="patients/:patientId" element={<PatientDetailsPage />} />
          <Route path="appointments" element={<AppointmentsPage />} />
          <Route path="appointments/:appointmentId" element={<AppointmentDetailsPage />} />
          <Route path="doctors" element={<DoctorsPage />} />
          <Route path="doctors/import" element={<DoctorImportPage />} />
          <Route path="doctors/:doctorId" element={<DoctorDetailsPage />} />
          <Route path="specialties" element={<SpecialtiesPage />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="staff" element={<StaffPage />} />
          <Route path="records" element={<RecordsPage />} />
          <Route path="records/:recordId" element={<RecordDetailsPage />} />
          <Route element={<RequireFeature feature="treatment-plans" />}>
            <Route path="treatment-plans" element={<TreatmentPlansPage />} />
            <Route path="treatment-plans/:planId" element={<TreatmentPlanDetailsPage />} />
          </Route>
          <Route element={<RequireFeature feature="prescriptions" />}>
            <Route path="prescriptions" element={<PrescriptionsPage />} />
            <Route path="prescriptions/:prescriptionId" element={<PrescriptionDetailsPage />} />
          </Route>
          <Route element={<RequireFeature feature="packages" />}>
            <Route path="packages" element={<PackagesPage />} />
          </Route>
          <Route path="contracts" element={<ContractsPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="billing/:invoiceId" element={<InvoiceDetailsPage />} />
          <Route path="cash-drawer" element={<CashDrawerPage />} />
          <Route path="finance" element={<FinancePage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="audit-log" element={<AuditLogPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>
      <Route element={<RequireAuth role="platform" />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="clinics" element={<ClinicsPage />} />
          <Route path="clinics/new" element={<ClinicCreatePage />} />
          <Route path="clinics/:clinicId" element={<ClinicDetailsPage />} />
          <Route path="clinics/:clinicId/edit" element={<ClinicEditPage />} />
          <Route path="subscriptions" element={<SubscriptionsPage />} />
          <Route path="collections" element={<CollectionsPage />} />
          <Route path="activity" element={<ActivityLogPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
