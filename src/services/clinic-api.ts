import { api } from '../lib/axios.ts'
import { fetchAllPages, unwrapData, unwrapList, type ApiEnvelope } from '../lib/api.ts'
import type { AppointmentFormValues, AppointmentStatus, DayAppointment, SeriesResult } from '../types/appointment.types.ts'
import type {
  ClinicianShare,
  PaymentMethod,
  StaffCut,
  UsdLedger,
  EarningsMode,
  MyEarnings,
  OnlineShare,
  EarningsReport,
  EarningSession,
  BalanceEntryValues,
  Expense,
  ExpenseFormValues,
  PatientBalance,
  InvoiceFormValues,
  PaymentFormValues,
  ProfitSummary,
  YearSummary,
  RefundFormValues,
} from '../types/billing.types.ts'
import type { ServiceFormValues, SpecialtyFormValues } from '../types/catalog.types.ts'
import type { ClinicProfileValues, ClinicReminders } from '../types/clinic.types.ts'
import type { DoctorFormValues, DoctorImportResult, DoctorImportRow, WorkingHours } from '../types/doctor.types.ts'
import type { DashboardSummary, ReportRange, ReportSummary } from '../types/dashboard.types.ts'
import type { PatientFormValues, PatientImportResult, PatientImportRow, RiskFlagLevel } from '../types/patient.types.ts'
import type { ClinicDrug, ClinicDrugValues, PrescriptionFormValues, PrescriptionPad } from '../types/prescription.types.ts'
import type { EnrollmentFormValues, PackageFormValues } from '../types/package.types.ts'
import type { AuditFilters } from '../types/audit.types.ts'
import type { MeasureFormValues, MeasureId, PublicMeasureRequest } from '../types/measure.types.ts'
import {
  psychiatricRecordTypes,
  type AppointmentImportDoctor,
  type AppointmentImportResult,
  type AppointmentImportRow,
  type MedicalRecordFormValues,
  type RecordImportAuthor,
  type RecordImportResult,
  type RecordImportRow,
} from '../types/record.types.ts'
import type { SiteScreening, SiteScreeningInput } from '../types/screening.types.ts'
import type { TreatmentPlanFormValues } from '../types/treatment-plan.types.ts'
import type { AppNotification } from '../types/common.types.ts'
import type { DayOff, DayOffVisit } from '../types/front-desk.types.ts'
import type { CashClosing, DaySummary, FollowUpChange, FollowUpDue, OpenShift, PatientVisit, QueueScreen, VisitDetails } from '../types/front-desk.types.ts'
import type { RolePermissionTable, StaffFormValues } from '../types/staff.types.ts'
import type { SpecialtyTool } from '../types/specialty-tools.types.ts'
import {
  appointmentPayload,
  depositPayload,
  mapAppointment,
  mapDayAppointment,
  mapNotification,
  mapClinic,
  mapDoctor,
  mapInvoice,
  mapPatient,
  mapPayment,
  mapPackage,
  mapPatientPackage,
  mapPrescription,
  mapAuditEntry,
  mapRecord,
  mapService,
  mapTreatmentPlan,
  mapUnbilledSession,
  mapMeasureRequest,
  mapMeasureResponse,
  mapSpecialty,
  mapStaff,
  toApiStaffRole,
} from './mappers.ts'

async function listResource<T>(
  path: string,
  mapItem: (raw: Record<string, unknown>) => T,
  params: Record<string, string | number | undefined> = {},
) {
  return fetchAllPages(async (page, limit) => {
    const { data } = await api.get<ApiEnvelope<Record<string, unknown>[]>>(path, {
      params: { ...params, page, limit },
    })
    return {
      items: (data.data ?? []).map((item) => mapItem(item)),
      totalPages: data.meta?.totalPages ?? 1,
    }
  })
}

// An appointment's specialty is the service's, when the clinician practises it.
function appointmentSpecialty(
  doctor: { specialtyId: string; specialtyIds: string[] } | undefined,
  service: { specialtyId: string } | undefined,
) {
  if (service && (!doctor || doctor.specialtyIds.includes(service.specialtyId))) return service.specialtyId
  return doctor?.specialtyId
}

export const clinicApi = {
  async dashboard() {
    return unwrapData(await api.get<ApiEnvelope<DashboardSummary>>('/reports/dashboard'))
  },

  async report(range: ReportRange) {
    return unwrapData(await api.get<ApiEnvelope<ReportSummary>>('/reports/summary', { params: { range } }))
  },

  async notifications(): Promise<AppNotification[]> {
    const raw = unwrapData(await api.get<ApiEnvelope<Array<Record<string, unknown>>>>('/notifications'))
    return raw.map(mapNotification)
  },

  async markNotificationsRead(): Promise<AppNotification[]> {
    const raw = unwrapData(await api.post<ApiEnvelope<Array<Record<string, unknown>>>>('/notifications/read'))
    return raw.map(mapNotification)
  },

  async dayAppointments(date: string, doctorId?: string): Promise<DayAppointment[]> {
    const raw = unwrapData(
      await api.get<ApiEnvelope<Array<Record<string, unknown>>>>('/appointments/day', { params: { date, ...(doctorId ? { doctorId } : {}) } }),
    )
    return raw.map(mapDayAppointment)
  },

  async currentClinic() {
    const raw = unwrapData(await api.get<ApiEnvelope<Record<string, unknown>>>('/clinics/current'))
    return mapClinic(raw)
  },

  async patients() {
    return listResource('/patients', mapPatient)
  },

  async patient(id: string) {
    try {
      const raw = unwrapData(await api.get<ApiEnvelope<Record<string, unknown>>>(`/patients/${id}`))
      return mapPatient(raw)
    } catch {
      return null
    }
  },

  async saveCareTeam(id: string, team: { primaryDoctorId: string; primaryTherapistId: string }) {
    const body = { primaryDoctorId: team.primaryDoctorId || null, primaryTherapistId: team.primaryTherapistId || null }
    return mapPatient(unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/patients/${id}`, body)))
  },

  async savePatient(values: PatientFormValues, id?: string) {
    const payload = {
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      phone: values.phone,
      // Left out while still unknown (imported patients), so the rest can be saved.
      ...(values.dateOfBirth ? { dateOfBirth: values.dateOfBirth } : {}),
      ...(values.gender ? { gender: values.gender } : {}),
      status: values.status,
      notes: values.notes,
      address: values.address,
      nationalId: values.nationalId,
      emergencyContact: values.emergencyContact,
      referralSource: values.referralSource,
      title: values.title,
      secondPhone: values.secondPhone,
      nationality: values.nationality,
      maritalStatus: values.maritalStatus,
      occupation: values.occupation,
      allergies: values.allergies,
      primaryDoctorId: values.primaryDoctorId || null,
      primaryTherapistId: values.primaryTherapistId || null,
      tags: values.tags,
      insuranceCompany: values.insuranceCompany,
      insuranceNumber: values.insuranceNumber,
      contractId: values.contractId || null,
      referralDetails: values.referralDetails,
      referredByPatientId: values.referralSource === 'friend' ? values.referredByPatientId || null : null,
      ...(!id && values.specialDiscount?.kind ? { specialDiscount: values.specialDiscount } : {}),
    }
    const raw = id
      ? unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/patients/${id}`, payload))
      : unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/patients', payload))
    return mapPatient(raw)
  },

  async logExport(patients: number, records: number) {
    await api.post('/patients/export-log', { patients, records })
  },

  async importRecords(rows: RecordImportRow[], authors: RecordImportAuthor[], dryRun: boolean) {
    return unwrapData(await api.post<ApiEnvelope<RecordImportResult>>('/medical-records/import', { rows, authors, dryRun }))
  },

  async importAppointments(rows: AppointmentImportRow[], doctors: AppointmentImportDoctor[], dryRun: boolean) {
    return unwrapData(await api.post<ApiEnvelope<AppointmentImportResult>>('/appointments/import', { rows, doctors, dryRun }, { timeout: 120_000 }))
  },

  async importPatients(rows: PatientImportRow[], dryRun: boolean) {
    return unwrapData(await api.post<ApiEnvelope<PatientImportResult>>('/patients/import', { rows, dryRun }))
  },

  async setRiskFlag(patientId: string, level: RiskFlagLevel, note: string) {
    return mapPatient(unwrapData(await api.put<ApiEnvelope<Record<string, unknown>>>(`/patients/${patientId}/risk-flag`, { level, note })))
  },

  async setSpecialDiscount(patientId: string, discount: { kind: string; type: 'percent' | 'fixed'; value: number; note: string }) {
    return mapPatient(unwrapData(await api.put<ApiEnvelope<Record<string, unknown>>>(`/patients/${patientId}/special-discount`, discount)))
  },

  async appointments() {
    return listResource('/appointments', mapAppointment)
  },

  async appointment(id: string) {
    try {
      const raw = unwrapData(await api.get<ApiEnvelope<Record<string, unknown>>>(`/appointments/${id}`))
      return mapAppointment(raw)
    } catch {
      return null
    }
  },

  async saveAppointment(values: AppointmentFormValues, id?: string) {
    const doctors = await this.doctors()
    const services = await this.services()
    const doctor = doctors.find((item) => item.id === values.doctorId)
    const service = services.find((item) => item.id === values.serviceId)
    const specialtyId = appointmentSpecialty(doctor, service)
    if (!specialtyId) {
      throw new Error('slot')
    }
    const payload = appointmentPayload(values, specialtyId)
    if (!id && values.repeatEvery) {
      throw new Error('Use createSeries for recurring sessions')
    }
    const raw = id
      ? unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/appointments/${id}`, payload))
      : unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/appointments', { ...payload, ...depositPayload(values) }))
    return mapAppointment(raw)
  },

  async createSeries(values: AppointmentFormValues): Promise<SeriesResult> {
    const [doctors, services] = await Promise.all([this.doctors(), this.services()])
    const specialtyId = appointmentSpecialty(
      doctors.find((item) => item.id === values.doctorId),
      services.find((item) => item.id === values.serviceId),
    )
    if (!specialtyId || !values.repeatEvery) {
      throw new Error('slot')
    }
    const raw = unwrapData(
      await api.post<ApiEnvelope<{ created: Record<string, unknown>[]; skipped: SeriesResult['skipped']; depositRefused?: boolean }>>('/appointments/series', {
        ...appointmentPayload(values, specialtyId),
        ...depositPayload(values),
        repeat: values.repeatEvery === 'custom'
          ? { every: 'custom', count: values.repeatCount, interval: values.repeatInterval, unit: values.repeatUnit }
          : { every: values.repeatEvery, count: values.repeatCount },
      }),
    )
    return { created: raw.created.map((item) => mapAppointment(item)), skipped: raw.skipped, ...(raw.depositRefused ? { depositRefused: true } : {}) }
  },

  async saveDeposit(appointmentId: string, amount: number, method: PaymentMethod) {
    return mapAppointment(unwrapData(await api.put<ApiEnvelope<Record<string, unknown>>>(`/appointments/${appointmentId}/deposit`, { amount, method })))
  },

  async cancelAppointment(id: string, scope: 'one' | 'following') {
    const { data } = await api.post<{ data: Record<string, unknown>; meta?: { cancelled?: number; kept?: number } }>(`/appointments/${id}/cancel`, { scope })
    return { appointment: mapAppointment(data.data), cancelled: data.meta?.cancelled ?? 1, kept: data.meta?.kept ?? 0 }
  },

  async remindAppointment(id: string) {
    return mapAppointment(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/appointments/${id}/remind`)))
  },

  async setFollowUp(id: string, change: FollowUpChange) {
    return mapAppointment(unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/appointments/${id}/follow-up`, change)))
  },

  async dayOffOpen(doctorId: string | undefined, date: string): Promise<{ doctorId: string; date: string; open: number }> {
    return unwrapData(await api.get<ApiEnvelope<{ doctorId: string; date: string; open: number }>>('/appointments/day-off', { params: { date, ...(doctorId ? { doctorId } : {}) } }))
  },

  async callOffDay(doctorId: string, date: string): Promise<{ cancelled: number; left: number; items: DayOffVisit[] }> {
    return unwrapData(await api.post<ApiEnvelope<{ cancelled: number; left: number; items: DayOffVisit[] }>>('/appointments/day-off', { doctorId, date }))
  },

  async dayOffVisits(): Promise<DayOffVisit[]> {
    return unwrapData(await api.get<ApiEnvelope<DayOffVisit[]>>('/appointments/absences'))
  },

  async daysOff(): Promise<DayOff[]> {
    return unwrapData(await api.get<ApiEnvelope<DayOff[]>>('/appointments/days-off'))
  },

  async undoDayOff(doctorId: string, date: string): Promise<{ restored: number; kept: number; retry: number }> {
    return unwrapData(await api.post<ApiEnvelope<{ restored: number; kept: number; retry: number }>>('/appointments/day-off/undo', { doctorId, date }))
  },

  async closeDayOffList(ids: string[]): Promise<{ closed: number }> {
    return unwrapData(await api.post<ApiEnvelope<{ closed: number }>>('/appointments/absences/close', { ids }))
  },

  async markDayOffMessaged(id: string): Promise<{ id: string; messagedAt: string }> {
    return unwrapData(await api.post<ApiEnvelope<{ id: string; messagedAt: string }>>(`/appointments/${id}/absence-messaged`))
  },

  async followUpsDue(): Promise<FollowUpDue[]> {
    return unwrapData(await api.get<ApiEnvelope<FollowUpDue[]>>('/appointments/follow-ups'))
  },

  async openShift(): Promise<OpenShift> {
    return unwrapData(await api.get<ApiEnvelope<OpenShift>>('/cash-drawer/current'))
  },

  async closeShift(values: { countedCash: number; notes?: string }): Promise<CashClosing> {
    return unwrapData(await api.post<ApiEnvelope<CashClosing>>('/cash-drawer/close', values))
  },

  async cashClosings(): Promise<CashClosing[]> {
    return unwrapData(await api.get<ApiEnvelope<CashClosing[]>>('/cash-drawer/closings'))
  },

  async createQueueScreen(): Promise<{ token: string }> {
    return unwrapData(await api.post<ApiEnvelope<{ token: string }>>('/clinics/current/queue-display'))
  },

  async removeQueueScreen() {
    return unwrapData(await api.delete<ApiEnvelope<{ removed: boolean }>>('/clinics/current/queue-display'))
  },

  async daySummary(date?: string): Promise<DaySummary> {
    return unwrapData(await api.get<ApiEnvelope<DaySummary>>('/reports/day-summary', { params: date ? { date } : {} }))
  },

  async onlineRequests(): Promise<DayAppointment[]> {
    return unwrapData(await api.get<ApiEnvelope<Array<Record<string, unknown>>>>('/appointments/online-requests')).map(mapDayAppointment)
  },

  async markConfirmationSent(id: string) {
    return mapAppointment(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/appointments/${id}/confirmation-sent`)))
  },

  async markWhatsappReminded(id: string) {
    return mapAppointment(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/appointments/${id}/whatsapp-reminded`)))
  },

  /** Records the pulses a laser session used; null clears them. */
  async recordPulses(id: string, pulses: number | null) {
    return mapAppointment(unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/appointments/${id}/pulses`, { pulses })))
  },

  async setAppointmentStatus(id: string, status: AppointmentStatus) {
    const raw = unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/appointments/${id}/status`, { status }))
    return mapAppointment(raw)
  },

  async availability(doctorId: string, date: string, serviceId?: string) {
    const raw = unwrapList(await api.get<ApiEnvelope<Array<{ time: string; available: boolean }>>>('/appointments/availability', {
      params: { doctorId, date, serviceId },
    }))
    return raw.filter((item) => item.available).map((item) => item.time)
  },

  async doctors() {
    return listResource('/doctors', mapDoctor)
  },

  async doctor(id: string) {
    try {
      const raw = unwrapData(await api.get<ApiEnvelope<Record<string, unknown>>>(`/doctors/${id}`))
      return mapDoctor(raw)
    } catch {
      return null
    }
  },

  async importDoctors(rows: DoctorImportRow[], dryRun: boolean) {
    return unwrapData(await api.post<ApiEnvelope<DoctorImportResult>>('/doctors/import', { rows, dryRun }))
  },

  async saveDoctor(values: DoctorFormValues, id?: string) {
    const payload = {
      firstName: values.firstName,
      lastName: values.lastName,
      nameAr: values.nameAr,
      specialtyIds: values.specialtyIds,
      email: values.email,
      phone: values.phone,
      status: values.status,
      yearsExperience: values.yearsExperience,
      bio: values.bio,
      serviceIds: values.serviceIds,
      workingHours: values.workingHours,
      byArrival: values.byArrival,
    }
    const raw = id
      ? unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/doctors/${id}`, payload))
      : unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/doctors', payload))
    return mapDoctor(raw)
  },

  async specialties() {
    const raw = unwrapList(await api.get<ApiEnvelope<Record<string, unknown>[]>>('/specialties'))
    return raw.map(mapSpecialty)
  },

  async saveSpecialty(values: SpecialtyFormValues, id?: string) {
    const payload = {
      department: values.department,
      name: values.name,
      description: values.description,
      active: values.active,
    }
    const raw = id
      ? unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/specialties/${id}`, payload))
      : unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/specialties', payload))
    return mapSpecialty(raw)
  },

  async services() {
    const raw = unwrapList(await api.get<ApiEnvelope<Record<string, unknown>[]>>('/services'))
    return raw.map(mapService)
  },

  async remove(path: string) {
    return (await api.delete<ApiEnvelope<{ id?: string; deactivated?: boolean; doctorsStopped?: number; archived?: boolean } | null>>(path)).data?.data ?? null
  },

  async siteScreenings(patientId: string) {
    return unwrapList(await api.get<ApiEnvelope<SiteScreening[]>>('/screenings', { params: { patientId } }))
  },

  async saveService(values: ServiceFormValues, id?: string) {
    const payload = {
      specialtyId: values.specialtyId,
      name: values.name,
      durationMinutes: values.durationMinutes,
      price: values.price,
      mode: values.mode,
      currency: values.currency,
      visitType: values.visitType,
      surgery: values.surgery,
      pricePerPulse: values.pricePerPulse,
      active: values.active,
      onSite: values.onSite,
      ...(values.doctorShare ? { doctorShare: values.doctorShare } : {}),
    }
    const raw = id
      ? unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/services/${id}`, payload))
      : unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/services', payload))
    return mapService(raw)
  },

  async rolePermissions() {
    return unwrapData(await api.get<ApiEnvelope<RolePermissionTable>>('/clinics/current/permissions'))
  },

  async saveRolePermissions(role: string, permissions: string[] | null) {
    return unwrapData(await api.put<ApiEnvelope<RolePermissionTable>>(`/clinics/current/permissions/${role}`, { permissions }))
  },

  async staff() {
    const raw = unwrapList(await api.get<ApiEnvelope<Record<string, unknown>[]>>('/staff'))
    return raw.map(mapStaff)
  },

  async saveStaff(values: StaffFormValues, id?: string, owner = false) {
    if (id) {
      const raw = unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/staff/${id}`, {
        fullName: `${values.firstName} ${values.lastName}`.trim(),
        phone: values.phone,
        // The owner stays the owner: only their name and phone change.
        ...(owner ? {} : { role: toApiStaffRole(values.role), status: values.status }),
      }))
      return mapStaff(raw)
    }
    const raw = unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/staff', {
      fullName: `${values.firstName} ${values.lastName}`.trim(),
      email: values.email,
      phone: values.phone,
      role: toApiStaffRole(values.role),
      status: values.status,
      password: values.password || undefined,
    }))
    return mapStaff(raw)
  },

  /** One patient's notes, or one clinician's (newest first). */
  async records(params: { patientId?: string; doctorId?: string }) {
    return listResource('/medical-records', mapRecord, params)
  },

  /** A page of the clinic's notes, newest first, optionally only those of patients matching `search`. */
  async recordsPage(page: number, search: string, limit = 25) {
    const { data } = await api.get<ApiEnvelope<Record<string, unknown>[]>>('/medical-records', {
      params: { page, limit, ...(search.trim() ? { search: search.trim() } : {}) },
    })
    return { items: (data.data ?? []).map(mapRecord), pages: data.meta?.totalPages ?? 1, total: data.meta?.total ?? 0 }
  },

  /** A clinician's latest notes (one request), for suggestions learned from their own writing. */
  async recentRecords(doctorId: string) {
    const { data } = await api.get<ApiEnvelope<Record<string, unknown>[]>>('/medical-records', { params: { doctorId, page: 1, limit: 100 } })
    return (data.data ?? []).map(mapRecord)
  },

  async record(id: string) {
    try {
      const raw = unwrapData(await api.get<ApiEnvelope<Record<string, unknown>>>(`/medical-records/${id}`))
      return mapRecord(raw)
    } catch {
      return null
    }
  },

  async saveRecord(values: MedicalRecordFormValues, id?: string, appointmentId?: string) {
    const psychiatric = psychiatricRecordTypes.includes(values.type)
    const therapy = values.type === 'therapy-session'
    const payload = {
      patientId: values.patientId,
      type: values.type,
      date: values.date,
      reason: values.reason,
      historyOfPresentIllness: psychiatric ? values.historyOfPresentIllness : '',
      ...(values.type === 'psychiatric-assessment'
        ? {
            complaintInformant: values.complaintInformant,
            organicHistory: values.organicHistory,
            differentialDiagnosis: values.differentialDiagnosis,
          }
        : {}),
      ...(psychiatric ? { mentalStatus: values.mentalStatus } : {}),
      ...(psychiatric || therapy ? { risk: values.risk } : {}),
      ...(therapy ? { session: values.session } : {}),
      ...(therapy && !id && values.patientPackageId ? { patientPackageId: values.patientPackageId } : {}),
      ...(appointmentId ? { appointmentId } : {}),
      diagnosis: values.diagnosis,
      diagnosisCode: values.diagnosisCode,
      notes: values.notes,
      ...(therapy ? { privateNotes: values.privateNotes } : {}),
      treatment: values.treatment,
    }
    const raw = id
      ? unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/medical-records/${id}`, payload))
      : unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/medical-records', payload))
    return mapRecord(raw)
  },

  /** A short follow-up or session note: date, notes and optionally the appointment it belongs to. */
  async quickRecord(input: { patientId: string; type: 'psychiatric-follow-up' | 'therapy-session'; date: string; notes: string; appointmentId?: string }) {
    const body = { ...input, ...(input.appointmentId ? {} : { appointmentId: undefined }) }
    return mapRecord(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/medical-records', body)))
  },

  async updateRecordNotes(id: string, notes: string) {
    return mapRecord(unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/medical-records/${id}`, { notes })))
  },

  async signRecord(id: string) {
    return mapRecord(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/medical-records/${id}/sign`)))
  },

  async addRecordAddendum(id: string, text: string) {
    return mapRecord(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/medical-records/${id}/addenda`, { text })))
  },

  async auditLog(filters: AuditFilters) {
    const { data } = await api.get<ApiEnvelope<Record<string, unknown>[]>>('/audit-logs', {
      params: { ...filters, limit: 50 },
    })
    return {
      items: (data.data ?? []).map((item) => mapAuditEntry(item)),
      totalPages: data.meta?.totalPages ?? 1,
      total: data.meta?.total ?? 0,
    }
  },

  async treatmentPlans(patientId?: string) {
    return listResource('/treatment-plans', mapTreatmentPlan, { patientId })
  },

  async treatmentPlan(id: string) {
    try {
      const raw = unwrapData(await api.get<ApiEnvelope<Record<string, unknown>>>(`/treatment-plans/${id}`))
      return mapTreatmentPlan(raw)
    } catch {
      return null
    }
  },

  async saveTreatmentPlan(values: TreatmentPlanFormValues, id?: string) {
    const payload = {
      patientId: values.patientId,
      focus: values.focus,
      goals: values.goals.split('\n').map((goal) => goal.trim()).filter(Boolean),
      interventions: values.interventions,
      frequency: values.frequency,
      startDate: values.startDate,
      reviewDate: values.reviewDate,
      status: values.status,
      notes: values.notes,
    }
    const raw = id
      ? unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/treatment-plans/${id}`, payload))
      : unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/treatment-plans', payload))
    return mapTreatmentPlan(raw)
  },

  async packages() {
    return listResource('/packages', mapPackage)
  },

  async savePackage(values: PackageFormValues, id?: string) {
    const payload = {
      department: values.department,
      name: values.name,
      description: values.description,
      unit: values.unit,
      ...(values.unit === 'pulses' ? { pulseCount: values.pulseCount } : { sessionCount: values.sessionCount }),
      price: values.price,
      validityMonths: values.validityMonths,
      serviceIds: values.serviceIds,
      active: values.active,
    }
    const raw = id
      ? unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/packages/${id}`, payload))
      : unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/packages', payload))
    return mapPackage(raw)
  },

  async patientPackages(patientId?: string) {
    return listResource('/packages/enrollments', mapPatientPackage, { patientId })
  },

  async assignPackage(values: EnrollmentFormValues) {
    const raw = unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/packages/enrollments', values))
    return mapPatientPackage(raw)
  },

  async usePackageSession(id: string) {
    const raw = unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/packages/enrollments/${id}/use`))
    return mapPatientPackage(raw)
  },

  async drugs() {
    return unwrapData(await api.get<ApiEnvelope<ClinicDrug[]>>('/drugs'))
  },

  async saveDrug(values: Partial<ClinicDrugValues>, id?: string) {
    const request = id ? api.patch<ApiEnvelope<ClinicDrug>>(`/drugs/${id}`, values) : api.post<ApiEnvelope<ClinicDrug>>('/drugs', values)
    return unwrapData(await request)
  },

  async prescriptionPad() {
    return unwrapData(await api.get<ApiEnvelope<PrescriptionPad>>('/prescription-pad'))
  },

  /** A pad image (background or a doctor's signature), fetched with the member's token. */
  /** `version` is in the address so a copy an older app version let the browser keep is never used. */
  async padImage(path: string, version: number) {
    const { data } = await api.get<Blob>(`/prescription-pad/${path}`, { params: { v: version }, responseType: 'blob' })
    return data
  },

  async savePadBackground(image: string) {
    return unwrapData(await api.put<ApiEnvelope<PrescriptionPad>>('/prescription-pad/background', { image }))
  },

  async removePadBackground() {
    return unwrapData(await api.delete<ApiEnvelope<PrescriptionPad>>('/prescription-pad/background'))
  },

  async saveSignature(image: string) {
    return unwrapData(await api.put<ApiEnvelope<PrescriptionPad>>('/prescription-pad/signature', { image }))
  },

  async removeSignature() {
    return unwrapData(await api.delete<ApiEnvelope<PrescriptionPad>>('/prescription-pad/signature'))
  },

  async prescriptions(patientId?: string) {
    return listResource('/prescriptions', mapPrescription, { patientId })
  },

  async prescription(id: string) {
    try {
      const raw = unwrapData(await api.get<ApiEnvelope<Record<string, unknown>>>(`/prescriptions/${id}`))
      return mapPrescription(raw)
    } catch {
      return null
    }
  },

  async issuePrescription(values: PrescriptionFormValues) {
    const payload = {
      patientId: values.patientId,
      ...(values.recordId ? { recordId: values.recordId } : {}),
      date: values.date,
      items: values.items.map((item) => ({
        drugName: item.drugName.trim(),
        strength: item.strength.trim(),
        form: item.form.trim(),
        dose: item.dose.trim(),
        frequency: item.frequency.trim(),
        duration: item.duration.trim(),
        instructions: item.instructions.trim(),
      })),
      ...(values.diagnosis.trim() ? { diagnosis: values.diagnosis.trim() } : {}),
      notes: values.notes,
    }
    return mapPrescription(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/prescriptions', payload)))
  },

  async cancelPrescription(id: string, reason: string) {
    return mapPrescription(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/prescriptions/${id}/cancel`, { reason })))
  },

  async myClinicianProfile() {
    const raw = unwrapData(await api.get<ApiEnvelope<Record<string, unknown> | null>>('/doctors/me'))
    return raw ? mapDoctor(raw) : null
  },

  async invoices() {
    return listResource('/invoices', mapInvoice)
  },

  async invoice(id: string) {
    try {
      const raw = unwrapData(await api.get<ApiEnvelope<Record<string, unknown>>>(`/invoices/${id}`))
      return mapInvoice(raw)
    } catch {
      return null
    }
  },

  async payments() {
    return listResource('/payments', mapPayment)
  },

  async measures(patientId: string) {
    return unwrapList(await api.get<ApiEnvelope<Record<string, unknown>[]>>('/measures', { params: { patientId } })).map((item) => mapMeasureResponse(item))
  },

  async recordMeasure(values: MeasureFormValues) {
    return mapMeasureResponse(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/measures', {
      patientId: values.patientId,
      measure: values.measure,
      answers: values.answers,
      takenOn: values.takenOn,
      ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
    })))
  },

  async measureRequests(patientId: string) {
    return unwrapList(await api.get<ApiEnvelope<Record<string, unknown>[]>>('/measures/requests', { params: { patientId } })).map((item) => mapMeasureRequest(item))
  },

  async createMeasureRequest(patientId: string, measures: MeasureId[]) {
    return mapMeasureRequest(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/measures/requests', { patientId, measures })))
  },

  async cancelMeasureRequest(id: string) {
    return mapMeasureRequest(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/measures/requests/${id}/cancel`)))
  },

  async appointmentInvoices(appointmentId: string) {
    return listResource('/invoices', mapInvoice, { appointmentId })
  },

  async unbilledSessions() {
    return unwrapList(await api.get<ApiEnvelope<Record<string, unknown>[]>>('/invoices/unbilled')).map((item) => mapUnbilledSession(item))
  },

  async invoiceForAppointment(appointmentId: string) {
    return mapInvoice(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/invoices/from-appointment', { appointmentId })))
  },

  async saveInvoice(values: InvoiceFormValues, id?: string, canDiscount = true) {
    const discount = canDiscount ? { discount: values.discount || 0 } : {}
    const items = values.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    }))
    const raw = id
      ? unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>(`/invoices/${id}`, {
        dueOn: values.dueOn,
        items,
        ...discount,
      }))
      : unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/invoices', {
        patientId: values.patientId,
        issuedOn: values.issuedOn,
        dueOn: values.dueOn,
        status: 'open',
        items,
        ...(values.currency ? { currency: values.currency } : {}),
        ...discount,
      }))
    return mapInvoice(raw)
  },

  async refundPayment(paymentId: string, values: RefundFormValues) {
    return mapPayment(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/payments/${paymentId}/refund`, values)))
  },

  async patientBalance(patientId: string) {
    return unwrapData(await api.get<ApiEnvelope<PatientBalance>>(`/payments/balances/${patientId}`))
  },

  async balanceEntry(patientId: string, kind: 'deposit' | 'withdraw', values: BalanceEntryValues) {
    await api.post(`/payments/balances/${patientId}/${kind}`, { ...values, notes: values.notes.trim() || undefined })
  },

  async voidInvoice(invoiceId: string, reason: string) {
    return mapInvoice(unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>(`/invoices/${invoiceId}/void`, { reason })))
  },

  async expenses(from: string, to: string) {
    return unwrapData(await api.get<ApiEnvelope<Expense[]>>('/finance/expenses', { params: { from, to } }))
  },

  async saveExpense(values: ExpenseFormValues, id?: string) {
    const body = { ...values, notes: values.notes || undefined }
    return unwrapData(
      id
        ? await api.patch<ApiEnvelope<Expense>>(`/finance/expenses/${id}`, body)
        : await api.post<ApiEnvelope<Expense>>('/finance/expenses', body),
    )
  },

  async usdLedger(from: string, to: string) {
    return unwrapData(await api.get<ApiEnvelope<UsdLedger>>('/finance/usd', { params: { from, to } }))
  },

  async profit(from: string, to: string) {
    return unwrapData(await api.get<ApiEnvelope<ProfitSummary>>('/finance/profit', { params: { from, to } }))
  },

  async yearly(year: number) {
    return unwrapData(await api.get<ApiEnvelope<YearSummary>>('/finance/yearly', { params: { year: String(year) } }))
  },

  async earnings(from: string, to: string, mode: EarningsMode = 'all') {
    return unwrapData(await api.get<ApiEnvelope<EarningsReport>>('/finance/earnings', { params: { from, to, mode } }))
  },

  async earningSessions(from: string, to: string, doctorId?: string) {
    return unwrapData(await api.get<ApiEnvelope<EarningSession[]>>('/finance/earnings/sessions', { params: { from, to, ...(doctorId ? { doctorId } : {}) } }))
  },

  async myEarnings(from: string, to: string, mode: EarningsMode = 'all') {
    return unwrapData(await api.get<ApiEnvelope<MyEarnings>>('/finance/mine', { params: { from, to, mode } }))
  },

  async saveOnlineShare(doctorId: string, share: OnlineShare) {
    return unwrapData(await api.put<ApiEnvelope<unknown>>(`/finance/shares/${doctorId}/online`, share))
  },

  async saveShare(doctorId: string, share: ClinicianShare) {
    return unwrapData(await api.put<ApiEnvelope<unknown>>(`/finance/shares/${doctorId}`, share))
  },

  async staffCuts() {
    return unwrapData(await api.get<ApiEnvelope<StaffCut[]>>('/finance/staff-cuts'))
  },

  async saveStaffCuts(cuts: Array<{ userId: string; amount: number; onlineAmount: number; ownerAmount: number }>) {
    return unwrapData(await api.put<ApiEnvelope<StaffCut[]>>('/finance/staff-cuts', { cuts }))
  },

  async savePayment(values: PaymentFormValues) {
    const raw = unwrapData(await api.post<ApiEnvelope<Record<string, unknown>>>('/payments', {
      invoiceId: values.invoiceId,
      amount: values.amount,
      method: values.method,
      paidOn: values.paidOn,
    }))
    return mapPayment(raw)
  },

  async saveSpecialtyTools(specialtyTools: SpecialtyTool[]) {
    return mapClinic(unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>('/clinics/current', { specialtyTools })))
  },

  async saveReminderSettings(reminders: ClinicReminders) {
    return mapClinic(unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>('/clinics/current', { reminders })))
  },

  async saveClinicProfile(values: ClinicProfileValues) {
    const raw = unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>('/clinics/current', values))
    return mapClinic(raw)
  },

  async saveClinicHours(workingHours: WorkingHours[], applyHoursToDoctors = false) {
    const raw = unwrapData(await api.patch<ApiEnvelope<Record<string, unknown>>>('/clinics/current', { workingHours, applyHoursToDoctors }))
    return mapClinic(raw)
  },
}

export const bookingApi = {
  async load(slug: string) {
    try {
      const [clinicRaw, specialtiesRaw, doctorsRaw, servicesRaw] = await Promise.all([
        unwrapData(await api.get<ApiEnvelope<Record<string, unknown>>>(`/public/clinics/${slug}`)),
        unwrapList(await api.get<ApiEnvelope<Record<string, unknown>[]>>(`/public/clinics/${slug}/specialties`)),
        unwrapList(await api.get<ApiEnvelope<Record<string, unknown>[]>>(`/public/clinics/${slug}/doctors`)),
        unwrapList(await api.get<ApiEnvelope<Record<string, unknown>[]>>(`/public/clinics/${slug}/services`)),
      ])
      const clinicId = String(clinicRaw.id)
      return {
        clinic: mapClinic({
          ...clinicRaw,
          plan: 'yearly',
          annualFee: 0,
          renewalDate: '',
          createdAt: '',
          descriptionKey: '',
        }),
        specialties: specialtiesRaw.map((item) => mapSpecialty({ ...item, clinicId })),
        doctors: doctorsRaw.map((item) => mapDoctor({ ...item, clinicId })),
        services: servicesRaw.map((item) => mapService({ ...item, clinicId })),
        appointments: [],
      }
    } catch {
      return null
    }
  },

  resolveService(clinicId: string, specialtyId: string, doctorId: string, services?: ReturnType<typeof mapService>[], doctors?: ReturnType<typeof mapDoctor>[]) {
    const doctor = (doctors ?? []).find((item) => item.id === doctorId && item.clinicId === clinicId)
    if (!doctor) {
      return null
    }
    const matched = (services ?? []).filter(
      (item) => item.clinicId === clinicId && item.active && doctor.serviceIds.includes(item.id),
    )
    return matched.find((item) => item.specialtyId === specialtyId) ?? null
  },

  async slots(slug: string, doctorId: string, date: string, serviceId?: string) {
    return unwrapList(await api.get<ApiEnvelope<Array<{ time: string; end?: string; available: boolean; byArrival?: boolean }>>>(`/public/clinics/${slug}/slots`, {
      params: { doctorId, date, serviceId },
    }))
  },

  async create(input: {
    slug: string
    specialtyId: string
    doctorId: string
    serviceId: string
    date: string
    time: string
    firstName: string
    lastName: string
    phone: string
    email: string
    gender: 'female' | 'male'
    dateOfBirth: string
    reason: string
    nationality?: string
    nationalityCode?: string
    screening?: SiteScreeningInput | null
  }) {
    const raw = unwrapData(await api.post<ApiEnvelope<{
      reference: string
      visitToken?: string | null
      appointment: Record<string, unknown>
      patient: Record<string, unknown>
    }>>(`/public/clinics/${input.slug}/bookings`, {
      specialtyId: input.specialtyId,
      doctorId: input.doctorId,
      serviceId: input.serviceId,
      date: input.date,
      startTime: input.time,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      email: input.email,
      gender: input.gender,
      dateOfBirth: input.dateOfBirth,
      reason: input.reason,
      ...(input.nationalityCode ? { nationality: input.nationality, nationalityCode: input.nationalityCode } : {}),
      ...(input.screening ? { screening: input.screening } : {}),
    }))
    return {
      appointment: mapAppointment(raw.appointment),
      patient: mapPatient({
        ...raw.patient,
        id: String(raw.appointment.patientId ?? ''),
        clinicId: String(raw.appointment.clinicId ?? ''),
        dateOfBirth: input.dateOfBirth,
        gender: input.gender,
        status: 'active',
        notes: '',
        createdAt: new Date().toISOString(),
      }),
      specialtyId: input.specialtyId,
      reference: raw.reference,
      // The follow-up page link, only for a patient file this booking opened.
      visitToken: raw.visitToken ?? null,
    }
  },

  /** Times a test can be booked: the clinic's hours, not a clinician's. */
  async testSlots(slug: string, serviceId: string, date: string) {
    return unwrapList(await api.get<ApiEnvelope<Array<{ time: string; end?: string; available: boolean }>>>(`/public/clinics/${slug}/test-slots`, {
      params: { serviceId, date },
    }))
  },

  async createTest(input: {
    slug: string
    serviceId: string
    date: string
    time: string
    firstName: string
    lastName: string
    phone: string
    email: string
    gender: 'female' | 'male'
    dateOfBirth: string
    reason: string
  }) {
    const raw = unwrapData(await api.post<ApiEnvelope<{
      reference: string
      visitToken?: string | null
      appointment: Record<string, unknown>
    }>>(`/public/clinics/${input.slug}/test-bookings`, {
      serviceId: input.serviceId,
      date: input.date,
      startTime: input.time,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      email: input.email,
      gender: input.gender,
      dateOfBirth: input.dateOfBirth,
      reason: input.reason,
    }))
    return {
      appointment: mapAppointment(raw.appointment),
      reference: raw.reference,
      visitToken: raw.visitToken ?? null,
    }
  },
}

/** The questionnaire link a patient opens without signing in. */
export const portalApi = {
  async visit(token: string): Promise<PatientVisit> {
    return unwrapData(await api.get<ApiEnvelope<PatientVisit>>(`/public/visits/${token}`))
  },

  async confirmVisit(token: string): Promise<PatientVisit> {
    return unwrapData(await api.post<ApiEnvelope<PatientVisit>>(`/public/visits/${token}/confirm`))
  },

  async cancelVisit(token: string): Promise<PatientVisit> {
    return unwrapData(await api.post<ApiEnvelope<PatientVisit>>(`/public/visits/${token}/cancel`))
  },

  async saveVisitDetails(token: string, details: Partial<VisitDetails>): Promise<PatientVisit> {
    return unwrapData(await api.patch<ApiEnvelope<PatientVisit>>(`/public/visits/${token}/details`, details))
  },

  async queueScreen(token: string): Promise<QueueScreen> {
    return unwrapData(await api.get<ApiEnvelope<QueueScreen>>(`/public/queue/${token}`))
  },
}

export const publicMeasureApi = {
  async load(token: string) {
    return unwrapData(await api.get<ApiEnvelope<PublicMeasureRequest>>(`/public/measures/${token}`))
  },

  async submit(token: string, answers: Partial<Record<MeasureId, number[]>>) {
    return unwrapData(
      await api.post<ApiEnvelope<{ safetyConcern: boolean; clinic: PublicMeasureRequest['clinic'] }>>(`/public/measures/${token}`, { answers }),
    )
  },
}
