import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { refreshClinicData } from '../lib/query-client.ts'
import { clinicApi, portalApi, publicMeasureApi } from '../services/clinic-api.ts'
import { platformApi } from '../services/platform-api.ts'
import type { AppointmentFormValues, AppointmentStatus } from '../types/appointment.types.ts'
import type { BalanceEntryValues, ClinicianShare, ExpenseFormValues, InvoiceFormValues, PaymentFormValues, RefundFormValues } from '../types/billing.types.ts'
import type { PaymentMethod as BillingPaymentMethod, EarningsMode, OnlineShare } from '../types/billing.types.ts'
import type { ServiceFormValues, SpecialtyFormValues } from '../types/catalog.types.ts'
import { clinicTypeProfile, type ClinicFeature } from '../types/clinic-type.ts'
import type { ClinicProfileValues, ClinicReminders, ClinicStatus } from '../types/clinic.types.ts'
import type { DoctorFormValues, DoctorImportRow } from '../types/doctor.types.ts'
import type { WorkingHours } from '../types/doctor.types.ts'
import type { ReportRange } from '../types/dashboard.types.ts'
import type { PatientFormValues, PatientImportRow, RiskFlagLevel } from '../types/patient.types.ts'
import type { PaymentChange, PaymentMethod, PlatformClinicFormValues } from '../types/platform.types.ts'
import type { EnrollmentFormValues, PackageFormValues } from '../types/package.types.ts'
import type { ClinicDrugValues, PrescriptionFormValues, PrescriptionPad } from '../types/prescription.types.ts'
import type { AuditFilters } from '../types/audit.types.ts'
import type { MeasureFormValues, MeasureId } from '../types/measure.types.ts'
import type { MedicalRecordFormValues } from '../types/record.types.ts'
import type { TreatmentPlanFormValues } from '../types/treatment-plan.types.ts'
import type { StaffFormValues } from '../types/staff.types.ts'
import type { FollowUpChange, VisitDetails } from '../types/front-desk.types.ts'
import type { SpecialtyTool } from '../types/specialty-tools.types.ts'

function saved<T>(work: () => Promise<T>) {
  return work().then((result) => refreshClinicData().then(() => result))
}

export function useDashboard() {
  return useQuery({ queryKey: ['dashboard'], queryFn: () => clinicApi.dashboard() })
}

export function useReport(range: ReportRange) {
  return useQuery({ queryKey: ['reports', range], queryFn: () => clinicApi.report(range) })
}

/** The member's own notices. Polled so arrivals show up without a reload. */
export function useNotifications(enabled = true) {
  return useQuery({ queryKey: ['notifications'], queryFn: () => clinicApi.notifications(), enabled, refetchInterval: 15_000, refetchIntervalInBackground: true })
}

export function useMarkNotificationsRead() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => clinicApi.markNotificationsRead(),
    onSuccess: (data) => client.setQueryData(['notifications'], data),
  })
}

/** One day's appointments for the dashboard, kept fresh so the front desk and clinicians see each other's changes. */
export function useDayAppointments(date: string, doctorId?: string) {
  const enabled = useMayLoad('appointments.view')
  return useQuery({
    queryKey: ['appointments', 'day', date, doctorId ?? ''],
    queryFn: () => clinicApi.dayAppointments(date, doctorId),
    enabled,
    refetchInterval: 20_000,
  })
}

export function useCurrentClinic() {
  return useQuery({ queryKey: ['clinic'], queryFn: () => clinicApi.currentClinic() })
}

/**
 * Whether to load a list the member may not have access to. Until the clinic
 * (and so the member's permissions) has loaded, the API decides.
 */
function useMayLoad(permission: string) {
  const clinic = useCurrentClinic()
  return !clinic.data?.myPermissions || clinic.data.myPermissions.includes(permission)
}

export function usePatients() {
  const enabled = useMayLoad('patients.view')
  return useQuery({ queryKey: ['patients'], queryFn: () => clinicApi.patients(), enabled })
}

export function usePatient(id: string) {
  return useQuery({ queryKey: ['patients', id], queryFn: () => clinicApi.patient(id) })
}

export function useSaveCareTeam() {
  return useMutation({
    mutationFn: ({ id, ...team }: { id: string; primaryDoctorId: string; primaryTherapistId: string }) => saved(() => clinicApi.saveCareTeam(id, team)),
  })
}

export function useSavePatient() {
  return useMutation({
    mutationFn: ({ values, id }: { values: PatientFormValues; id?: string }) => saved(() => clinicApi.savePatient(values, id)),
  })
}

/** Bringing patients and notes in from a file, and exporting them. */
export function useCanImportPatients() {
  return useCan('patients.import')
}

export function usePatientImportCheck() {
  return useMutation({ mutationFn: (rows: PatientImportRow[]) => clinicApi.importPatients(rows, true) })
}

export function useImportPatients() {
  return useMutation({ mutationFn: (rows: PatientImportRow[]) => saved(() => clinicApi.importPatients(rows, false)) })
}

export function useAppointments() {
  const enabled = useMayLoad('appointments.view')
  return useQuery({ queryKey: ['appointments'], queryFn: () => clinicApi.appointments(), enabled })
}

export function useAppointment(id: string, options: { refetchInterval?: number } = {}) {
  return useQuery({ queryKey: ['appointments', id], queryFn: () => clinicApi.appointment(id), ...options })
}

export function useSaveDeposit() {
  return useMutation({
    mutationFn: ({ appointmentId, amount, method }: { appointmentId: string; amount: number; method: BillingPaymentMethod }) =>
      saved(() => clinicApi.saveDeposit(appointmentId, amount, method)),
  })
}

export function useSaveAppointment() {
  return useMutation({
    mutationFn: ({ values, id }: { values: AppointmentFormValues; id?: string }) =>
      saved(() => clinicApi.saveAppointment(values, id)),
  })
}

export function useCreateSeries() {
  return useMutation({ mutationFn: (values: AppointmentFormValues) => saved(() => clinicApi.createSeries(values)) })
}

export function useCancelAppointment() {
  return useMutation({
    mutationFn: ({ id, scope }: { id: string; scope: 'one' | 'following' }) => saved(() => clinicApi.cancelAppointment(id, scope)),
  })
}

export function useDayOffOpen(doctorId: string | undefined, date: string, enabled: boolean) {
  return useQuery({ queryKey: ['day-off', doctorId ?? 'me', date], queryFn: () => clinicApi.dayOffOpen(doctorId, date), enabled: enabled && Boolean(date) })
}

export function useCallOffDay() {
  return useMutation({ mutationFn: ({ doctorId, date }: { doctorId: string; date: string }) => saved(() => clinicApi.callOffDay(doctorId, date)) })
}

export function useDayOffVisits() {
  const enabled = useMayLoad('appointments.view')
  return useQuery({ queryKey: ['day-off-visits'], queryFn: () => clinicApi.dayOffVisits(), enabled })
}

export function useDaysOff(enabled: boolean) {
  return useQuery({ queryKey: ['days-off'], queryFn: () => clinicApi.daysOff(), enabled })
}

export function useUndoDayOff() {
  return useMutation({ mutationFn: ({ doctorId, date }: { doctorId: string; date: string }) => saved(() => clinicApi.undoDayOff(doctorId, date)) })
}

export function useCloseDayOffList() {
  return useMutation({ mutationFn: (ids: string[]) => saved(() => clinicApi.closeDayOffList(ids)) })
}

export function useMarkDayOffMessaged() {
  return useMutation({ mutationFn: (id: string) => saved(() => clinicApi.markDayOffMessaged(id)) })
}

export function useRemindAppointment() {
  return useMutation({ mutationFn: (id: string) => saved(() => clinicApi.remindAppointment(id)) })
}

/** Website bookings still waiting for the desk to confirm them with the patient. */
export function useOnlineRequests() {
  const enabled = useMayLoad('appointments.edit')
  return useQuery({ queryKey: ['appointments', 'online-requests'], queryFn: () => clinicApi.onlineRequests(), enabled, refetchInterval: 30_000 })
}

export function useMarkConfirmationSent() {
  return useMutation({ mutationFn: (id: string) => saved(() => clinicApi.markConfirmationSent(id)) })
}

export function useMarkWhatsappReminded() {
  return useMutation({ mutationFn: (id: string) => saved(() => clinicApi.markWhatsappReminded(id)) })
}

export function useFollowUpsDue() {
  const enabled = useMayLoad('appointments.edit')
  return useQuery({ queryKey: ['follow-ups'], queryFn: () => clinicApi.followUpsDue(), enabled })
}

export function useSetFollowUp() {
  return useMutation({
    mutationFn: ({ id, change }: { id: string; change: FollowUpChange }) => saved(() => clinicApi.setFollowUp(id, change)),
  })
}

export function useOpenShift() {
  return useQuery({ queryKey: ['cash-drawer', 'current'], queryFn: () => clinicApi.openShift(), refetchInterval: 30_000 })
}

export function useCashClosings() {
  return useQuery({ queryKey: ['cash-drawer', 'closings'], queryFn: () => clinicApi.cashClosings() })
}

export function useCloseShift() {
  return useMutation({ mutationFn: (values: { countedCash: number; notes?: string }) => saved(() => clinicApi.closeShift(values)) })
}

export function useCreateQueueScreen() {
  return useMutation({ mutationFn: () => saved(() => clinicApi.createQueueScreen()) })
}

export function useRemoveQueueScreen() {
  return useMutation({ mutationFn: () => saved(() => clinicApi.removeQueueScreen()) })
}

export function usePatientVisit(token: string) {
  return useQuery({ queryKey: ['patient-visit', token], queryFn: () => portalApi.visit(token), retry: false, refetchInterval: 20_000 })
}

/** The patient's own changes on their visit page; the page updates from the answer. */
export function usePatientVisitAction(token: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (action: { kind: 'confirm' } | { kind: 'cancel' } | { kind: 'details'; details: Partial<VisitDetails> }) =>
      action.kind === 'confirm' ? portalApi.confirmVisit(token) : action.kind === 'cancel' ? portalApi.cancelVisit(token) : portalApi.saveVisitDetails(token, action.details),
    onSuccess: (visit) => client.setQueryData(['patient-visit', token], visit),
  })
}

export function useQueueScreen(token: string) {
  return useQuery({ queryKey: ['queue-screen', token], queryFn: () => portalApi.queueScreen(token), retry: false, refetchInterval: 15_000 })
}

export function useDaySummary(date?: string) {
  const enabled = useMayLoad('finance.view')
  return useQuery({ queryKey: ['reports', 'day-summary', date ?? 'today'], queryFn: () => clinicApi.daySummary(date), enabled })
}

export function useRecordPulses() {
  return useMutation({
    mutationFn: ({ id, pulses }: { id: string; pulses: number | null }) => saved(() => clinicApi.recordPulses(id, pulses)),
  })
}

export function useAppointmentStatus() {
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: AppointmentStatus }) =>
      saved(() => clinicApi.setAppointmentStatus(id, status)),
  })
}

export function useDoctors() {
  return useQuery({ queryKey: ['doctors'], queryFn: () => clinicApi.doctors() })
}

export function useDoctor(id: string) {
  return useQuery({ queryKey: ['doctors', id], queryFn: () => clinicApi.doctor(id) })
}

export function useSaveDoctor() {
  return useMutation({
    mutationFn: ({ values, id }: { values: DoctorFormValues; id?: string }) => saved(() => clinicApi.saveDoctor(values, id)),
  })
}

export function useDoctorImportCheck() {
  return useMutation({ mutationFn: (rows: DoctorImportRow[]) => clinicApi.importDoctors(rows, true) })
}

export function useImportDoctors() {
  return useMutation({ mutationFn: (rows: DoctorImportRow[]) => saved(() => clinicApi.importDoctors(rows, false)) })
}

export function useSpecialties() {
  return useQuery({ queryKey: ['specialties'], queryFn: () => clinicApi.specialties() })
}

export function useSaveSpecialty() {
  return useMutation({
    mutationFn: ({ values, id }: { values: SpecialtyFormValues; id?: string }) =>
      saved(() => clinicApi.saveSpecialty(values, id)),
  })
}

export function useServices() {
  return useQuery({ queryKey: ['services'], queryFn: () => clinicApi.services() })
}

export function useDeleteItem() {
  return useMutation({ mutationFn: (path: string) => saved(() => clinicApi.remove(path)) })
}

export function useSaveService() {
  return useMutation({
    mutationFn: ({ values, id }: { values: ServiceFormValues; id?: string }) => saved(() => clinicApi.saveService(values, id)),
  })
}

export function useRolePermissions(enabled: boolean) {
  return useQuery({ queryKey: ['role-permissions'], queryFn: () => clinicApi.rolePermissions(), enabled })
}

export function useSaveRolePermissions() {
  return useMutation({
    mutationFn: ({ role, permissions }: { role: string; permissions: string[] | null }) =>
      saved(() => clinicApi.saveRolePermissions(role, permissions)),
  })
}

export function useStaff(enabled = true) {
  return useQuery({ queryKey: ['staff'], queryFn: () => clinicApi.staff(), enabled })
}

export function useSaveStaff() {
  return useMutation({
    mutationFn: ({ values, id, owner }: { values: StaffFormValues; id?: string; owner?: boolean }) => saved(() => clinicApi.saveStaff(values, id, owner)),
  })
}

// Roles that can open clinical notes (the API refuses everyone else).
const clinicalRoles = ['owner', 'admin', 'doctor', 'psychiatrist', 'therapist']

/** The signed-in member's role in the current clinic, once loaded. */
/** Whether the signed-in member has this permission in the current clinic. The API checks the same. */
export function useCan(permission: string) {
  return useCurrentClinic().data?.myPermissions?.includes(permission) ?? false
}

/** Booking new visits: therapists see and run their sessions but leave booking to the desk. */
export function useCanBook() {
  const clinic = useCurrentClinic().data
  return Boolean(clinic?.myPermissions?.includes('appointments.edit')) && clinic?.myRole !== 'therapist'
}

const DELETE_PERMISSION = {
  patients: 'patients.delete',
  appointments: 'appointments.delete',
  billing: 'billing.refund',
} as const

/** Whether the signed-in member may delete patients, appointments or billing entries. */
export function useCanDelete(kind: keyof typeof DELETE_PERMISSION) {
  return useCan(DELETE_PERMISSION[kind])
}

export function useMyClinicRole() {
  return useCurrentClinic().data?.myRole
}

/**
 * Whether the signed-in member can write prescriptions, as the server decides:
 * a psychiatrist in a mental-health clinic; a doctor (or an owner or admin with
 * their own clinician profile) in a general clinic.
 */
export function useCanPrescribe() {
  const clinic = useCurrentClinic().data
  const me = useMyClinicianProfile()
  const department = me.data?.department
  if (!clinic || me.data?.status === 'on-leave') return false
  if (clinic.type === 'general') return department === 'general' && ['doctor', 'owner', 'admin'].includes(clinic.myRole ?? '')
  return department === 'psychiatry' && ['psychiatrist', 'owner', 'admin'].includes(clinic.myRole ?? '')
}

/** Whether the clinic has more than one department, so naming one says something. */
export function useHasDepartments() {
  const clinic = useCurrentClinic()
  return clinicTypeProfile(clinic.data?.type).departments.length >= 2
}

/** Whether the clinic has therapists, so a patient can have a following therapist. */
export function useHasTherapists() {
  const clinic = useCurrentClinic()
  return (clinicTypeProfile(clinic.data?.type).departments as readonly string[]).includes('therapy')
}

/** Clinicians see only their own appointments and patients (the API's OWN_PATIENTS_ROLES). */
export function useSeesOwnOnly() {
  const role = useMyClinicRole()
  return role === 'doctor' || role === 'psychiatrist' || role === 'therapist'
}

export function useIsClinicalRole() {
  const role = useMyClinicRole()
  return role ? clinicalRoles.includes(role) : false
}

/** One patient's notes. */
export function usePatientRecords(patientId: string | undefined) {
  const clinical = useIsClinicalRole()
  return useQuery({
    queryKey: ['records', 'patient', patientId],
    queryFn: () => clinicApi.records({ patientId }),
    enabled: clinical && Boolean(patientId),
  })
}

/** A page of the clinic's notes; the previous page stays on screen while the next one loads. */
export function useRecordsPage(page: number, search: string) {
  const clinical = useIsClinicalRole()
  return useQuery({
    queryKey: ['records', 'page', page, search],
    queryFn: () => clinicApi.recordsPage(page, search),
    enabled: clinical,
    placeholderData: keepPreviousData,
  })
}

/** A clinician's latest notes. */
export function useRecentRecords(doctorId: string | undefined) {
  const clinical = useIsClinicalRole()
  return useQuery({
    queryKey: ['records', 'doctor', doctorId],
    queryFn: () => clinicApi.recentRecords(doctorId as string),
    enabled: clinical && Boolean(doctorId),
  })
}

export function useRecord(id: string, enabled = true) {
  return useQuery({ queryKey: ['records', id], queryFn: () => clinicApi.record(id), enabled: enabled && Boolean(id) })
}

export function useQuickRecord() {
  return useMutation({ mutationFn: (input: Parameters<typeof clinicApi.quickRecord>[0]) => saved(() => clinicApi.quickRecord(input)) })
}

export function useUpdateRecordNotes() {
  return useMutation({ mutationFn: ({ id, notes }: { id: string; notes: string }) => saved(() => clinicApi.updateRecordNotes(id, notes)) })
}

export function useSaveRecord() {
  return useMutation({
    mutationFn: ({ values, id, appointmentId }: { values: MedicalRecordFormValues; id?: string; appointmentId?: string }) =>
      saved(() => clinicApi.saveRecord(values, id, appointmentId)),
  })
}

export function useSetRiskFlag() {
  return useMutation({
    mutationFn: ({ patientId, level, note }: { patientId: string; level: RiskFlagLevel; note: string }) =>
      saved(() => clinicApi.setRiskFlag(patientId, level, note)),
  })
}

export function useSetSpecialDiscount() {
  return useMutation({
    mutationFn: ({ patientId, ...discount }: { patientId: string; kind: string; type: 'percent' | 'fixed'; value: number; note: string }) =>
      saved(() => clinicApi.setSpecialDiscount(patientId, discount)),
  })
}

export function useSignRecord() {
  return useMutation({ mutationFn: (id: string) => saved(() => clinicApi.signRecord(id)) })
}

export function useAddRecordAddendum() {
  return useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => saved(() => clinicApi.addRecordAddendum(id, text)),
  })
}

export function useAuditLog(filters: AuditFilters) {
  return useQuery({ queryKey: ['audit-log', filters], queryFn: () => clinicApi.auditLog(filters) })
}

export function useClinicFeature(feature: ClinicFeature) {
  const clinic = useCurrentClinic()
  return Boolean(clinic.data) && clinicTypeProfile(clinic.data?.type).features.includes(feature)
}

export function useTreatmentPlans(patientId?: string) {
  // Plans are clinical: the front desk doesn't read them.
  const feature = useClinicFeature('treatment-plans')
  const clinical = useIsClinicalRole()
  const enabled = feature && clinical
  return useQuery({
    queryKey: ['treatment-plans', patientId ?? 'all'],
    queryFn: () => clinicApi.treatmentPlans(patientId),
    enabled,
  })
}

export function useTreatmentPlan(id: string) {
  return useQuery({ queryKey: ['treatment-plans', 'detail', id], queryFn: () => clinicApi.treatmentPlan(id) })
}

export function useSaveTreatmentPlan() {
  return useMutation({
    mutationFn: ({ values, id }: { values: TreatmentPlanFormValues; id?: string }) =>
      saved(() => clinicApi.saveTreatmentPlan(values, id)),
  })
}

export function usePackages() {
  const enabled = useClinicFeature('packages')
  return useQuery({ queryKey: ['packages'], queryFn: () => clinicApi.packages(), enabled })
}

export function useSavePackage() {
  return useMutation({
    mutationFn: ({ values, id }: { values: PackageFormValues; id?: string }) => saved(() => clinicApi.savePackage(values, id)),
  })
}

export function usePatientPackages(patientId?: string, options: { refetchInterval?: number; refetchOnMount?: boolean | 'always' } = {}) {
  const enabled = useClinicFeature('packages')
  return useQuery({
    queryKey: ['patient-packages', patientId ?? 'all'],
    queryFn: () => clinicApi.patientPackages(patientId),
    enabled: enabled && patientId !== '',
    ...options,
  })
}

export function useAssignPackage() {
  return useMutation({ mutationFn: (values: EnrollmentFormValues) => saved(() => clinicApi.assignPackage(values)) })
}

export function usePackageSession() {
  return useMutation({ mutationFn: (id: string) => saved(() => clinicApi.usePackageSession(id)) })
}

export function usePrescriptions(patientId?: string) {
  return useQuery({ queryKey: ['prescriptions', patientId ?? 'all'], queryFn: () => clinicApi.prescriptions(patientId) })
}

export function usePrescription(id: string) {
  return useQuery({ queryKey: ['prescriptions', 'detail', id], queryFn: () => clinicApi.prescription(id) })
}

/** The clinic's drug list; kept for a while, it changes only when someone edits it. */
export function useDrugs(enabled = true) {
  const feature = useClinicFeature('prescriptions')
  return useQuery({ queryKey: ['drugs'], queryFn: () => clinicApi.drugs(), enabled: enabled && feature, staleTime: 10 * 60 * 1000 })
}

export function useSaveDrug() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ values, id }: { values: Partial<ClinicDrugValues>; id?: string }) => clinicApi.saveDrug(values, id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['drugs'] }),
  })
}

export function usePrescriptionPad() {
  const feature = useClinicFeature('prescriptions')
  return useQuery({ queryKey: ['prescription-pad'], queryFn: () => clinicApi.prescriptionPad(), enabled: feature, staleTime: 10 * 60 * 1000 })
}

/**
 * A pad image as an object URL, or '' while loading. `version` is the image's
 * stamp from the pad, so a new upload fetches again; null skips the request.
 */
export function usePadImage(path: string, version: number | null | undefined) {
  // The object URL lives in the cache with the image, so every sheet showing it shares one.
  const image = useQuery({
    queryKey: ['prescription-pad', 'image', path, version],
    queryFn: async () => URL.createObjectURL(await clinicApi.padImage(path, version ?? 0)),
    enabled: Boolean(version),
    staleTime: Infinity,
    gcTime: Infinity,
  })
  return version ? image.data ?? '' : ''
}

export function usePadMutation<T>(work: (input: T) => Promise<PrescriptionPad>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: work,
    onSuccess: (pad) => client.setQueryData(['prescription-pad'], pad),
  })
}

export function useIssuePrescription() {
  return useMutation({
    mutationFn: (values: PrescriptionFormValues) => saved(() => clinicApi.issuePrescription(values)),
  })
}

export function useCancelPrescription() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => saved(() => clinicApi.cancelPrescription(id, reason)),
  })
}

// The signed-in user's clinician profile in the active clinic, or null.
export function useMyClinicianProfile() {
  return useQuery({ queryKey: ['clinician', 'me'], queryFn: () => clinicApi.myClinicianProfile() })
}

export function useInvoices() {
  const enabled = useMayLoad('billing.view')
  return useQuery({ queryKey: ['invoices'], queryFn: () => clinicApi.invoices(), enabled })
}

export function useInvoice(id: string) {
  return useQuery({ queryKey: ['invoices', id], queryFn: () => clinicApi.invoice(id) })
}

export function usePayments() {
  const enabled = useMayLoad('billing.view')
  return useQuery({ queryKey: ['payments'], queryFn: () => clinicApi.payments(), enabled })
}

export function useAppointmentInvoices(appointmentId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['invoices', 'appointment', appointmentId],
    queryFn: () => clinicApi.appointmentInvoices(appointmentId ?? ''),
    enabled: Boolean(appointmentId) && enabled,
  })
}

export function useUnbilledSessions() {
  return useQuery({ queryKey: ['invoices', 'unbilled'], queryFn: () => clinicApi.unbilledSessions() })
}

export function useInvoiceForAppointment() {
  return useMutation({ mutationFn: (appointmentId: string) => saved(() => clinicApi.invoiceForAppointment(appointmentId)) })
}

export function useSaveSpecialtyTools() {
  return useMutation({ mutationFn: (tools: SpecialtyTool[]) => saved(() => clinicApi.saveSpecialtyTools(tools)) })
}

export function useSaveReminderSettings() {
  return useMutation({ mutationFn: (reminders: ClinicReminders) => saved(() => clinicApi.saveReminderSettings(reminders)) })
}

export function useSaveInvoice() {
  return useMutation({
    // canDiscount false (anyone but the owner): the server applies the patient's standing discount.
    mutationFn: ({ values, id, canDiscount = true }: { values: InvoiceFormValues; id?: string; canDiscount?: boolean }) =>
      saved(() => clinicApi.saveInvoice(values, id, canDiscount)),
  })
}

export function useRefundPayment() {
  return useMutation({
    mutationFn: ({ paymentId, values }: { paymentId: string; values: RefundFormValues }) =>
      saved(() => clinicApi.refundPayment(paymentId, values)),
  })
}

export function usePatientBalance(patientId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['balance', patientId],
    queryFn: () => clinicApi.patientBalance(patientId as string),
    enabled: Boolean(patientId) && enabled,
  })
}

export function useBalanceEntry() {
  return useMutation({
    mutationFn: ({ patientId, kind, values }: { patientId: string; kind: 'deposit' | 'withdraw'; values: BalanceEntryValues }) =>
      saved(() => clinicApi.balanceEntry(patientId, kind, values)),
  })
}

export function useVoidInvoice() {
  return useMutation({
    mutationFn: ({ invoiceId, reason }: { invoiceId: string; reason: string }) => saved(() => clinicApi.voidInvoice(invoiceId, reason)),
  })
}

export function useExpenses(from: string, to: string) {
  return useQuery({ queryKey: ['finance', 'expenses', from, to], queryFn: () => clinicApi.expenses(from, to) })
}

export function useSaveExpense() {
  return useMutation({
    mutationFn: ({ values, id }: { values: ExpenseFormValues; id?: string }) => saved(() => clinicApi.saveExpense(values, id)),
  })
}

export function useUsdLedger(from: string, to: string) {
  return useQuery({ queryKey: ['finance', 'usd', from, to], queryFn: () => clinicApi.usdLedger(from, to) })
}

export function useProfit(from: string, to: string) {
  return useQuery({ queryKey: ['finance', 'profit', from, to], queryFn: () => clinicApi.profit(from, to) })
}

export function useYearSummary(year: number) {
  return useQuery({ queryKey: ['finance', 'yearly', year], queryFn: () => clinicApi.yearly(year) })
}

export function useEarnings(from: string, to: string, mode: EarningsMode = 'all') {
  return useQuery({ queryKey: ['finance', 'earnings', from, to, mode], queryFn: () => clinicApi.earnings(from, to, mode) })
}

/** A clinician's own sessions and pay; null when no clinician profile is linked. */
export function useMyEarnings(from: string, to: string, mode: EarningsMode, enabled = true) {
  return useQuery({
    queryKey: ['finance', 'mine', from, to, mode],
    queryFn: () => clinicApi.myEarnings(from, to, mode).catch(() => null),
    enabled,
  })
}

export function useSaveOnlineShare() {
  return useMutation({
    mutationFn: ({ doctorId, share }: { doctorId: string; share: OnlineShare }) => saved(() => clinicApi.saveOnlineShare(doctorId, share)),
  })
}

export function useSaveShare() {
  return useMutation({
    mutationFn: ({ doctorId, share }: { doctorId: string; share: ClinicianShare }) => saved(() => clinicApi.saveShare(doctorId, share)),
  })
}

export function useStaffCuts(enabled = true) {
  return useQuery({ queryKey: ['finance', 'staff-cuts'], queryFn: () => clinicApi.staffCuts(), enabled })
}

export function useSaveStaffCuts() {
  return useMutation({
    mutationFn: (cuts: Array<{ userId: string; amount: number; onlineAmount: number; ownerAmount: number }>) => saved(() => clinicApi.saveStaffCuts(cuts)),
  })
}

export function useSavePayment() {
  return useMutation({ mutationFn: (values: PaymentFormValues) => saved(() => clinicApi.savePayment(values)) })
}

export function useSaveClinicProfile() {
  return useMutation({ mutationFn: (values: ClinicProfileValues) => saved(() => clinicApi.saveClinicProfile(values)) })
}

export function useSaveClinicHours() {
  return useMutation({
    mutationFn: ({ hours, toDoctors }: { hours: WorkingHours[]; toDoctors: boolean }) => saved(() => clinicApi.saveClinicHours(hours, toDoctors)),
  })
}

export function useAdminOverview() {
  return useQuery({
    queryKey: ['admin'],
    queryFn: async () => {
      const data = await platformApi.stats()
      return {
        clinics: data.clinics ?? [],
        total: data.totalClinics ?? 0,
        active: data.activeClinics ?? 0,
        trial: data.trialClinics ?? 0,
        arr: data.arr ?? 0,
        newThisMonth: data.newThisMonth ?? 0,
        renewals: data.renewals ?? [],
        dormant: data.dormant ?? [],
        income: data.income ?? [],
        demoVisits: data.demoVisits ?? null,
      }
    },
  })
}

export function useAdminClinics(filters: {
  page: number
  search: string
  status: string
  subscriptionStatus: string
  due?: string
  limit?: number
}) {
  return useQuery({
    queryKey: ['admin', 'clinics', filters],
    queryFn: () => platformApi.listClinics({
      page: filters.page,
      limit: filters.limit ?? 10,
      search: filters.search,
      status: filters.status,
      subscriptionStatus: filters.subscriptionStatus,
      due: filters.due,
    }),
  })
}

export function useAdminClinic(id: string) {
  return useQuery({
    queryKey: ['admin', 'clinics', id],
    queryFn: () => platformApi.getClinic(id),
    enabled: Boolean(id),
  })
}

export function useClinicStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ClinicStatus }) => platformApi.setStatus(id, status),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}

export function useCreatePlatformClinic() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: PlatformClinicFormValues) => platformApi.createClinic(values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}

export function useUpdatePlatformClinic() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: PlatformClinicFormValues }) =>
      platformApi.updateClinic(id, values),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'clinics', variables.id] })
    },
  })
}

/** Platform actions on one clinic; each refreshes the admin data after it. */
function useAdminAction<T>(run: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: run,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}

export function useRenewClinic() {
  return useAdminAction(({ id, ...body }: { id: string; amountDue?: number; amount?: number; method?: PaymentMethod; paidAt?: string; note?: string }) => platformApi.renew(id, body))
}

export function useCollectPayment() {
  return useAdminAction(({ id, ...body }: { id: string; amount: number; method?: PaymentMethod; paidAt?: string; note?: string }) => platformApi.collect(id, body))
}

export function useUpdatePayment() {
  return useAdminAction(({ id, paymentId, ...body }: PaymentChange & { id: string; paymentId: string }) => platformApi.updatePayment(id, paymentId, body))
}

export function useRemovePayment() {
  return useAdminAction(({ id, paymentId }: { id: string; paymentId: string }) => platformApi.removePayment(id, paymentId))
}

export function useCollections() {
  return useQuery({ queryKey: ['admin', 'collections'], queryFn: () => platformApi.collections() })
}

export function useSaveClinicNotes() {
  return useAdminAction(({ id, notes }: { id: string; notes: string }) => platformApi.saveNotes(id, notes))
}

export function useSaveClinicLogo() {
  return useAdminAction(({ id, dataUrl }: { id: string; dataUrl: string | null }) => platformApi.saveLogo(id, dataUrl))
}

export function useResetOwnerPassword() {
  return useAdminAction(({ id, password }: { id: string; password: string }) => platformApi.resetOwnerPassword(id, password))
}

export function useChangeOwnerEmail() {
  return useAdminAction(({ id, email }: { id: string; email: string }) => platformApi.changeOwnerEmail(id, email))
}

export function usePlatformLogs(page: number, clinicId?: string) {
  return useQuery({
    queryKey: ['admin', 'logs', page, clinicId ?? ''],
    queryFn: () => platformApi.logs({ page, clinicId }),
  })
}

export function useMeasures(patientId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['measures', patientId],
    queryFn: () => clinicApi.measures(patientId ?? ''),
    enabled: Boolean(patientId) && enabled,
  })
}

export function useRecordMeasure() {
  return useMutation({ mutationFn: (values: MeasureFormValues) => saved(() => clinicApi.recordMeasure(values)) })
}

export function useMeasureRequests(patientId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['measures', 'requests', patientId],
    queryFn: () => clinicApi.measureRequests(patientId ?? ''),
    enabled: Boolean(patientId) && enabled,
  })
}

export function useCreateMeasureRequest() {
  return useMutation({
    mutationFn: ({ patientId, measures }: { patientId: string; measures: MeasureId[] }) =>
      saved(() => clinicApi.createMeasureRequest(patientId, measures)),
  })
}

export function useCancelMeasureRequest() {
  return useMutation({ mutationFn: (id: string) => saved(() => clinicApi.cancelMeasureRequest(id)) })
}

export function usePublicMeasure(token: string) {
  return useQuery({ queryKey: ['public-measure', token], queryFn: () => publicMeasureApi.load(token), retry: false })
}

export function useSubmitPublicMeasure(token: string) {
  return useMutation({
    mutationFn: (answers: Partial<Record<MeasureId, number[]>>) => publicMeasureApi.submit(token, answers),
  })
}
