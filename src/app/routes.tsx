import { clinicSlugForHost } from '../config/clinic-domains.ts'
import { lazy, Suspense, type ComponentType } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useCurrentClinic } from '../hooks/use-clinic.ts'
import { clinicTypeProfile, type ClinicFeature } from '../types/clinic-type.ts'
import { useAuth } from '../features/auth/use-auth.ts'
import { AdminLayout } from '../layouts/AdminLayout.tsx'
import { AuthLayout } from '../layouts/AuthLayout.tsx'
import { DashboardLayout } from '../layouts/DashboardLayout.tsx'
import type { SessionRole } from '../types/common.types.ts'
import { Spinner } from '../components/ui/Spinner.tsx'
import { PageErrorBoundary } from '../components/common/PageErrorBoundary.tsx'

/** A page whose code is downloaded the first time it is opened, not with the rest of the app. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any page, whatever its props
function page<M extends Record<K, ComponentType<any>>, K extends string>(load: () => Promise<M>, name: K) {
  // Storage can be blocked (private windows, strict settings); the app must still load.
  const stored = {
    get: () => { try { return sessionStorage.getItem('chunk-reload') } catch { return '1' } },
    set: () => { try { sessionStorage.setItem('chunk-reload', '1') } catch { /* no storage: no auto reload */ } },
    clear: () => { try { sessionStorage.removeItem('chunk-reload') } catch { /* nothing stored */ } },
  }
  return lazy(async () => {
    try {
      const module = await load()
      stored.clear()
      return { default: module[name] }
    } catch (error) {
      // A tab opened before a new version went live asks for files that are gone: reload once.
      if (!stored.get()) {
        stored.set()
        window.location.reload()
        return new Promise<never>(() => {})
      }
      throw error
    }
  })
}

const ForgotPasswordPage = page(() => import('../features/auth/pages/ForgotPasswordPage.tsx'), 'ForgotPasswordPage')
const LoginPage = page(() => import('../features/auth/pages/LoginPage.tsx'), 'LoginPage')
const ResetPasswordPage = page(() => import('../features/auth/pages/ResetPasswordPage.tsx'), 'ResetPasswordPage')
const AuditLogPage = page(() => import('../features/audit-log/pages/AuditLogPage.tsx'), 'AuditLogPage')
const BookingPage = page(() => import('../features/booking/pages/BookingPage.tsx'), 'BookingPage')
const PublicMeasurePage = page(() => import('../features/measures/pages/PublicMeasurePage.tsx'), 'PublicMeasurePage')
const AppointmentDetailsPage = page(() => import('../features/appointments/pages/AppointmentDetailsPage.tsx'), 'AppointmentDetailsPage')
const AppointmentsPage = page(() => import('../features/appointments/pages/AppointmentsPage.tsx'), 'AppointmentsPage')
const InvoiceDetailsPage = page(() => import('../features/billing/pages/InvoiceDetailsPage.tsx'), 'InvoiceDetailsPage')
const BillingPage = page(() => import('../features/billing/pages/BillingPage.tsx'), 'BillingPage')
const DashboardPage = page(() => import('../features/dashboard/pages/DashboardPage.tsx'), 'DashboardPage')
const DoctorDetailsPage = page(() => import('../features/doctors/pages/DoctorDetailsPage.tsx'), 'DoctorDetailsPage')
const DoctorsPage = page(() => import('../features/doctors/pages/DoctorsPage.tsx'), 'DoctorsPage')
const RecordDetailsPage = page(() => import('../features/medical-records/pages/RecordDetailsPage.tsx'), 'RecordDetailsPage')
const RecordsPage = page(() => import('../features/medical-records/pages/RecordsPage.tsx'), 'RecordsPage')
const PackagesPage = page(() => import('../features/packages/pages/PackagesPage.tsx'), 'PackagesPage')
const ContractsPage = page(() => import('../features/contracts/pages/ContractsPage.tsx'), 'ContractsPage')
const JobApplicationsPage = page(() => import('../features/job-applications/pages/JobApplicationsPage.tsx'), 'JobApplicationsPage')
const PrescriptionDetailsPage = page(() => import('../features/prescriptions/pages/PrescriptionDetailsPage.tsx'), 'PrescriptionDetailsPage')
const TreatmentPlanDetailsPage = page(() => import('../features/treatment-plans/pages/TreatmentPlanDetailsPage.tsx'), 'TreatmentPlanDetailsPage')
const TreatmentPlansPage = page(() => import('../features/treatment-plans/pages/TreatmentPlansPage.tsx'), 'TreatmentPlansPage')
const PrescriptionsPage = page(() => import('../features/prescriptions/pages/PrescriptionsPage.tsx'), 'PrescriptionsPage')
const NotFoundPage = page(() => import('../features/not-found/NotFoundPage.tsx'), 'NotFoundPage')
const LegalPage = page(() => import('../features/legal/LegalPage.tsx'), 'LegalPage')
const PatientDetailsPage = page(() => import('../features/patients/pages/PatientDetailsPage.tsx'), 'PatientDetailsPage')
const DoctorImportPage = page(() => import('../features/doctors/pages/DoctorImportPage.tsx'), 'DoctorImportPage')
const PatientImportPage = page(() => import('../features/patients/pages/PatientImportPage.tsx'), 'PatientImportPage')
const PatientsPage = page(() => import('../features/patients/pages/PatientsPage.tsx'), 'PatientsPage')
const RecordImportPage = page(() => import('../features/patients/pages/RecordImportPage.tsx'), 'RecordImportPage')
const AppointmentImportPage = page(() => import('../features/patients/pages/AppointmentImportPage.tsx'), 'AppointmentImportPage')
const AdminOverviewPage = page(() => import('../features/platform-admin/pages/AdminOverviewPage.tsx'), 'AdminOverviewPage')
const ClinicDetailsPage = page(() => import('../features/platform-admin/pages/ClinicDetailsPage.tsx'), 'ClinicDetailsPage')
const ClinicCreatePage = page(() => import('../features/platform-admin/pages/ClinicFormPage.tsx'), 'ClinicCreatePage')
const ClinicEditPage = page(() => import('../features/platform-admin/pages/ClinicFormPage.tsx'), 'ClinicEditPage')
const ClinicsPage = page(() => import('../features/platform-admin/pages/ClinicsPage.tsx'), 'ClinicsPage')
const SubscriptionsPage = page(() => import('../features/platform-admin/pages/SubscriptionsPage.tsx'), 'SubscriptionsPage')
const ActivityLogPage = page(() => import('../features/platform-admin/pages/ActivityLogPage.tsx'), 'ActivityLogPage')
const CollectionsPage = page(() => import('../features/platform-admin/pages/CollectionsPage.tsx'), 'CollectionsPage')
const FinancePage = page(() => import('../features/finance/pages/FinancePage.tsx'), 'FinancePage')
const CashDrawerPage = page(() => import('../features/cash-drawer/pages/CashDrawerPage.tsx'), 'CashDrawerPage')
const ReportsPage = page(() => import('../features/reports/pages/ReportsPage.tsx'), 'ReportsPage')
const ServicesPage = page(() => import('../features/services/pages/ServicesPage.tsx'), 'ServicesPage')
const SettingsPage = page(() => import('../features/settings/pages/SettingsPage.tsx'), 'SettingsPage')
const SpecialtiesPage = page(() => import('../features/specialties/pages/SpecialtiesPage.tsx'), 'SpecialtiesPage')
const StaffPage = page(() => import('../features/staff/pages/StaffPage.tsx'), 'StaffPage')
const QueueScreenPage = page(() => import('../features/portal/pages/QueueScreenPage.tsx'), 'QueueScreenPage')
const PatientVisitPage = page(() => import('../features/portal/pages/PatientVisitPage.tsx'), 'PatientVisitPage')
const LandingPage = page(() => import('../features/landing/pages/LandingPage.tsx'), 'LandingPage')

function HomePage() {
  const { session } = useAuth()
  // On a clinic's own domain the home page is its booking page.
  if (clinicSlugForHost()) return <BookingPage />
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
    <PageErrorBoundary>
    <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center"><Spinner /></div>}>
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
          <Route path="patients/import-appointments" element={<AppointmentImportPage />} />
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
          <Route path="job-applications" element={<JobApplicationsPage />} />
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
    </Suspense>
    </PageErrorBoundary>
  )
}
