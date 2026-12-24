import type { AuditAction, AuditEntry } from '../types/audit.types.ts'
import type { Appointment, AppointmentFormValues, DayAppointment, VisitType } from '../types/appointment.types.ts'
import type { AppNotification } from '../types/common.types.ts'
import type { Invoice, InvoiceStatus, Payment, UnbilledSession } from '../types/billing.types.ts'
import { measureIds, type MeasureId, type MeasureRequest, type MeasureResponse, type MeasureSeverity } from '../types/measure.types.ts'
import type { ClinicService, Specialty } from '../types/catalog.types.ts'
import { isClinicType } from '../types/clinic-type.ts'
import type { Clinic } from '../types/clinic.types.ts'
import type { Doctor } from '../types/doctor.types.ts'
import { isDepartment, type Department } from '../types/department.types.ts'
import {
  consentTypes,
  maritalStatuses,
  patientTitles,
  referralSources,
  riskFlagLevels,
  specialDiscountKinds,
  type ConsentType,
  type MaritalStatus,
  type Patient,
  type PatientTitle,
  type ReferralSource,
  type RiskFlagLevel,
} from '../types/patient.types.ts'
import type { PatientPackage, SessionPackage } from '../types/package.types.ts'
import {
  emptyMentalStatus,
  emptyOrganicHistory,
  emptyRisk,
  emptySession,
  recordTypes,
  type MedicalRecord,
  type MentalStatus,
  type RecordType,
  type RiskAssessment,
  type TherapySession,
} from '../types/record.types.ts'
import type { PlanStatus, TreatmentPlan } from '../types/treatment-plan.types.ts'
import { emptyPrescriptionItem, type Prescription, type PrescriptionItem } from '../types/prescription.types.ts'
import type { StaffMember, StaffRole, StaffStatus } from '../types/staff.types.ts'
import { specialtyTools, type SpecialtyTool } from '../types/specialty-tools.types.ts'
import { toClinicPlan } from '../utils/plans.ts'
import { todayIso } from '../utils/formatDate.ts'

function department(value: unknown): Department {
  return isDepartment(value) ? value : 'psychiatry'
}

function dateOnly(value: unknown) {
  if (!value) {
    return ''
  }
  return String(value).slice(0, 10)
}

export function mapClinic(raw: Record<string, unknown>): Clinic {
  return {
    id: String(raw.id),
    slug: String(raw.slug ?? ''),
    logo: String(raw.logo ?? ''),
    type: isClinicType(raw.type) ? raw.type : 'mental-health',
    name: String(raw.name ?? ''),
    city: String(raw.city ?? ''),
    country: String(raw.country ?? ''),
    phone: String(raw.phone ?? ''),
    email: String(raw.email ?? ''),
    address: String(raw.address ?? ''),
    status: (raw.status as Clinic['status']) ?? 'active',
    plan: toClinicPlan(raw.plan),
    annualFee: Number(raw.annualFee ?? 0),
    renewalDate: dateOnly(raw.subscriptionEndsAt || raw.renewalDate) || dateOnly(raw.subscriptionStartsAt),
    createdAt: dateOnly(raw.createdAt),
    descriptionKey: '',
    description: String(raw.description ?? ''),
    nameAr: String(raw.nameAr ?? ''),
    timezone: String(raw.timezone ?? 'Africa/Cairo'),
    workingHours: (raw.workingHours as Clinic['workingHours']) ?? [],
    queueDisplay: raw.queueDisplay === true,
    specialtyTools: Array.isArray(raw.specialtyTools)
      ? (raw.specialtyTools as string[]).filter((tool): tool is SpecialtyTool => (specialtyTools as readonly string[]).includes(tool))
      : [],
    reminders: {
      enabled: (raw.reminders as Record<string, unknown> | undefined)?.enabled !== false,
      hoursBefore: Number((raw.reminders as Record<string, unknown> | undefined)?.hoursBefore ?? 24),
      cancellationEmail: (raw.reminders as Record<string, unknown> | undefined)?.cancellationEmail !== false,
    },
    ...(typeof raw.myRole === 'string' ? { myRole: raw.myRole } : {}),
    ...(Array.isArray(raw.myPermissions) ? { myPermissions: raw.myPermissions as string[] } : {}),
  }
}

function mapSpecialDiscount(value: unknown): Patient['specialDiscount'] {
  const raw = (value ?? {}) as Record<string, unknown>
  return {
    kind: (specialDiscountKinds as readonly string[]).includes(String(raw.kind)) ? (raw.kind as Patient['specialDiscount']['kind']) : '',
    type: raw.type === 'fixed' ? 'fixed' : 'percent',
    value: Number(raw.value ?? 0),
    note: String(raw.note ?? ''),
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : null,
    updatedByName: String(raw.updatedByName ?? ''),
  }
}

export function mapPatient(raw: Record<string, unknown>): Patient {
  const contact = (raw.emergencyContact ?? {}) as Record<string, unknown>
  const flag = (raw.riskFlag ?? {}) as Record<string, unknown>
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    fileNumber: typeof raw.fileNumber === 'number' ? raw.fileNumber : null,
    title: (patientTitles as readonly string[]).includes(String(raw.title)) ? (raw.title as PatientTitle) : '',
    secondPhone: String(raw.secondPhone ?? ''),
    nationality: String(raw.nationality ?? ''),
    maritalStatus: (maritalStatuses as readonly string[]).includes(String(raw.maritalStatus)) ? (raw.maritalStatus as MaritalStatus) : '',
    occupation: String(raw.occupation ?? ''),
    allergies: String(raw.allergies ?? ''),
    primaryDoctorId: raw.primaryDoctorId ? String(raw.primaryDoctorId) : '',
    primaryTherapistId: raw.primaryTherapistId ? String(raw.primaryTherapistId) : '',
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    insuranceCompany: String(raw.insuranceCompany ?? ''),
    insuranceNumber: String(raw.insuranceNumber ?? ''),
    contractId: raw.contractId ? String(raw.contractId) : '',
    referralDetails: String(raw.referralDetails ?? ''),
    referredByPatientId: raw.referredByPatientId ? String(raw.referredByPatientId) : '',
    firstName: String(raw.firstName ?? ''),
    lastName: String(raw.lastName ?? ''),
    email: String(raw.email ?? ''),
    phone: String(raw.phone ?? ''),
    dateOfBirth: dateOnly(raw.dateOfBirth),
    gender: raw.gender === 'male' || raw.gender === 'female' ? raw.gender : '',
    status: (raw.status as Patient['status']) ?? 'active',
    deleted: Boolean(raw.deleted),
    notesKey: '',
    notes: String(raw.notes ?? ''),
    address: String(raw.address ?? ''),
    nationalId: String(raw.nationalId ?? ''),
    emergencyContact: {
      name: String(contact.name ?? ''),
      relationship: String(contact.relationship ?? ''),
      phone: String(contact.phone ?? ''),
    },
    referralSource: (referralSources as readonly string[]).includes(String(raw.referralSource))
      ? (raw.referralSource as ReferralSource)
      : '',
    consents: Array.isArray(raw.consents)
      ? (raw.consents as Record<string, unknown>[]).map((item) => ({
          id: String(item.id),
          type: (consentTypes as readonly string[]).includes(String(item.type)) ? (item.type as ConsentType) : 'treatment',
          givenOn: dateOnly(item.givenOn),
          recordedByName: String(item.recordedByName ?? ''),
          recordedAt: String(item.recordedAt ?? ''),
          withdrawnAt: item.withdrawnAt ? String(item.withdrawnAt) : null,
          withdrawnByName: String(item.withdrawnByName ?? ''),
        }))
      : [],
    riskFlag: {
      level: (riskFlagLevels as readonly string[]).includes(String(flag.level)) ? (flag.level as RiskFlagLevel) : 'none',
      source: flag.source === 'note' || flag.source === 'manual' || flag.source === 'measure' ? flag.source : '',
      sourceDate: String(flag.sourceDate ?? ''),
      updatedAt: flag.updatedAt ? String(flag.updatedAt) : null,
      ...(typeof flag.note === 'string' ? { note: flag.note } : {}),
      ...(typeof flag.updatedByName === 'string' ? { updatedByName: flag.updatedByName } : {}),
      ...(flag.sourceRecordId ? { sourceRecordId: String(flag.sourceRecordId) } : {}),
    },
    specialDiscount: mapSpecialDiscount(raw.specialDiscount),
    createdAt: dateOnly(raw.createdAt),
  }
}

function mapDeposit(raw: unknown): Appointment['deposit'] {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const amount = Number(value.amount ?? 0)
  return amount > 0 ? { amount, method: value.method as NonNullable<Appointment['deposit']>['method'], paidOn: String(value.paidOn ?? '') } : null
}

export function mapAppointment(raw: Record<string, unknown>): Appointment {
  return {
    ...(raw.depositRefused ? { depositRefused: true } : {}),
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    patientId: String(raw.patientId),
    doctorId: String(raw.doctorId),
    serviceId: String(raw.serviceId),
    department: department(raw.department),
    date: String(raw.date ?? ''),
    time: String(raw.startTime ?? raw.time ?? ''),
    ...(raw.endTime ? { endTime: String(raw.endTime) } : {}),
    ...(raw.filedOnly ? { filedOnly: true } : {}),
    status: (raw.status as Appointment['status']) ?? 'pending',
    source: (raw.source as Appointment['source']) ?? 'reception',
    reasonKey: '',
    reason: String(raw.notes ?? raw.reason ?? ''),
    patientPackageId: raw.patientPackageId ? String(raw.patientPackageId) : null,
    pulses: raw.pulses == null ? null : Number(raw.pulses),
    pulsesFromPackages: Number(raw.pulsesFromPackages ?? 0),
    contractId: raw.payer === 'contract' && raw.contractId ? String(raw.contractId) : null,
    approvalNumber: String(raw.approvalNumber ?? ''),
    deposit: mapDeposit(raw.deposit),
    mode: raw.mode === 'online' ? 'online' : 'in-person',
    visitType: (['first', 'follow-up', 'session', 'test'] as string[]).includes(String(raw.visitType)) ? (raw.visitType as VisitType) : '',
    byArrival: Boolean(raw.byArrival),
    meetingUrl: String(raw.meetingUrl ?? ''),
    seriesId: raw.seriesId ? String(raw.seriesId) : null,
    reminderSentAt: raw.reminderSentAt ? String(raw.reminderSentAt) : null,
    whatsappRemindedAt: raw.whatsappRemindedAt ? String(raw.whatsappRemindedAt) : null,
    confirmationSentAt: raw.confirmationSentAt ? String(raw.confirmationSentAt) : null,
    followUpOn: String(raw.followUpOn ?? ''),
    visitToken: String(raw.visitToken ?? ''),
    followUpContactedAt: raw.followUpContactedAt ? String(raw.followUpContactedAt) : null,
    followUpClosedAt: raw.followUpClosedAt ? String(raw.followUpClosedAt) : null,
    arrivedAt: raw.arrivedAt ? String(raw.arrivedAt) : null,
    startedAt: raw.startedAt ? String(raw.startedAt) : null,
    finishedAt: raw.finishedAt ? String(raw.finishedAt) : null,
  }
}

export function mapDayAppointment(raw: Record<string, unknown>): DayAppointment {
  return {
    ...mapAppointment(raw),
    endTime: String(raw.endTime ?? ''),
    patientName: String(raw.patientName ?? ''),
    patientPhone: String(raw.patientPhone ?? ''),
    patientFileNumber: typeof raw.patientFileNumber === 'number' ? raw.patientFileNumber : null,
    doctorName: String(raw.doctorName ?? ''),
    serviceName: String(raw.serviceName ?? ''),
    queue: raw.queue && typeof raw.queue === 'object' ? (raw.queue as DayAppointment['queue']) : null,
    arrivalNumber: typeof raw.arrivalNumber === 'number' ? raw.arrivalNumber : null,
  }
}

export function mapNotification(raw: Record<string, unknown>): AppNotification {
  return {
    id: String(raw.id),
    type: String(raw.type ?? '') as AppNotification['type'],
    appointmentId: raw.appointmentId ? String(raw.appointmentId) : null,
    patientId: raw.patientId ? String(raw.patientId) : null,
    patientName: String(raw.patientName ?? ''),
    doctorName: String(raw.doctorName ?? ''),
    serviceName: String(raw.serviceName ?? ''),
    byName: String(raw.byName ?? ''),
    visitDate: String(raw.visitDate ?? ''),
    visitTime: String(raw.visitTime ?? ''),
    count: Number(raw.count ?? 0),
    read: Boolean(raw.read),
    createdAt: String(raw.createdAt ?? ''),
  }
}

export function mapUnbilledSession(raw: Record<string, unknown>): UnbilledSession {
  return {
    appointmentId: String(raw.appointmentId),
    patientId: String(raw.patientId),
    doctorId: String(raw.doctorId),
    serviceId: String(raw.serviceId),
    serviceName: String(raw.serviceName ?? ''),
    price: Number(raw.price ?? 0),
    currency: raw.currency === 'USD' ? 'USD' : 'EGP',
    needsPulses: Boolean(raw.needsPulses),
    date: String(raw.date ?? ''),
    time: String(raw.startTime ?? ''),
  }
}

export function mapDoctor(raw: Record<string, unknown>): Doctor {
  return {
    id: String(raw.id),
    photo: String(raw.photo ?? ''),
    clinicId: String(raw.clinicId),
    firstName: String(raw.firstName ?? ''),
    lastName: String(raw.lastName ?? ''),
    nameAr: String(raw.nameAr ?? ''),
    specialtyId: String(raw.specialtyId ?? ''),
    specialtyIds: Array.isArray(raw.specialtyIds) && raw.specialtyIds.length
      ? raw.specialtyIds.map(String)
      : raw.specialtyId ? [String(raw.specialtyId)] : [],
    department: department(raw.department),
    email: String(raw.email ?? ''),
    phone: String(raw.phone ?? ''),
    status: (raw.status as Doctor['status']) ?? 'active',
    deleted: Boolean(raw.deleted),
    yearsExperience: Number(raw.yearsExperience ?? 0),
    bioKey: '',
    bio: String(raw.bio ?? ''),
    serviceIds: Array.isArray(raw.serviceIds) ? raw.serviceIds.map(String) : [],
    workingHours: (raw.workingHours as Doctor['workingHours']) ?? [],
    byArrival: Boolean(raw.byArrival),
  }
}

export function mapSpecialty(raw: Record<string, unknown>): Specialty {
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    department: department(raw.department),
    nameKey: '',
    name: String(raw.name ?? ''),
    descriptionKey: '',
    description: String(raw.description ?? ''),
    active: Boolean(raw.active ?? true),
    deleted: Boolean(raw.deleted),
  }
}

export function mapService(raw: Record<string, unknown>): ClinicService {
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    specialtyId: String(raw.specialtyId),
    department: department(raw.department),
    nameKey: '',
    name: String(raw.name ?? ''),
    durationMinutes: Number(raw.durationMinutes ?? 30),
    price: Number(raw.price ?? 0),
    mode: raw.mode === 'online' ? 'online' : 'in-person',
    visitType: (['first', 'follow-up', 'session', 'test'] as string[]).includes(String(raw.visitType)) ? (raw.visitType as VisitType) : '',
    currency: raw.currency === 'USD' ? 'USD' : 'EGP',
    surgery: Boolean(raw.surgery),
    pricePerPulse: Number(raw.pricePerPulse ?? 0),
    ...(raw.doctorShare && typeof raw.doctorShare === 'object'
      ? (() => {
          const share = raw.doctorShare as Record<string, unknown>
          const deductType = share.deductType === 'percent' || share.deductType === 'per-pulse' ? share.deductType : 'fixed'
          return { doctorShare: { percent: share.percent === null || share.percent === undefined ? null : Number(share.percent), deduct: Number(share.deduct ?? 0), deductType } as const }
        })()
      : {}),
    active: Boolean(raw.active ?? true),
    onSite: raw.onSite !== false,
    deleted: Boolean(raw.deleted),
  }
}

export function mapRecord(raw: Record<string, unknown>): MedicalRecord {
  const mentalStatus = (raw.mentalStatus ?? {}) as Partial<MentalStatus>
  const risk = (raw.risk ?? {}) as Partial<RiskAssessment>
  const session = (raw.session ?? {}) as Partial<TherapySession>
  const permissions = (raw.permissions ?? {}) as Record<string, unknown>
  const type = recordTypes.includes(raw.type as RecordType) ? (raw.type as RecordType) : 'general'
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    patientId: String(raw.patientId),
    patientName: String(raw.patientName ?? ''),
    doctorId: String(raw.doctorId),
    appointmentId: raw.appointmentId ? String(raw.appointmentId) : null,
    type,
    date: dateOnly(raw.date),
    reasonKey: '',
    reason: String(raw.reason ?? ''),
    complaintInformant: String(raw.complaintInformant ?? ''),
    historyOfPresentIllness: String(raw.historyOfPresentIllness ?? ''),
    organicHistory: { ...emptyOrganicHistory(), ...((raw.organicHistory as Record<string, string> | undefined) ?? {}) },
    differentialDiagnosis: String(raw.differentialDiagnosis ?? ''),
    mentalStatus: { ...emptyMentalStatus(), ...mentalStatus },
    risk: { ...emptyRisk(), ...risk },
    session: { ...emptySession(), ...session },
    patientPackageId: raw.patientPackageId ? String(raw.patientPackageId) : null,
    diagnosisKey: '',
    diagnosis: String(raw.diagnosis ?? ''),
    diagnosisCode: String(raw.diagnosisCode ?? ''),
    notesKey: '',
    notes: String(raw.notes ?? ''),
    privateNotes: typeof raw.privateNotes === 'string' ? raw.privateNotes : null,
    hasPrivateNotes: Boolean(raw.hasPrivateNotes),
    treatment: String(raw.treatment ?? ''),
    authorUserId: raw.authorUserId ? String(raw.authorUserId) : null,
    status: raw.status === 'signed' ? 'signed' : 'draft',
    signedAt: raw.signedAt ? String(raw.signedAt) : null,
    addenda: Array.isArray(raw.addenda)
      ? (raw.addenda as Record<string, unknown>[]).map((item) => ({
          id: String(item.id),
          text: String(item.text ?? ''),
          authorUserId: String(item.authorUserId ?? ''),
          authorName: String(item.authorName ?? ''),
          createdAt: String(item.createdAt ?? ''),
        }))
      : [],
    permissions: {
      canEdit: Boolean(permissions.canEdit),
      canDelete: Boolean(permissions.canDelete),
      canSign: Boolean(permissions.canSign),
      canAddAddendum: Boolean(permissions.canAddAddendum),
    },
  }
}

export function mapAuditEntry(raw: Record<string, unknown>): AuditEntry {
  return {
    id: String(raw.id),
    userId: String(raw.userId ?? ''),
    userName: String(raw.userName ?? ''),
    role: String(raw.role ?? ''),
    action: String(raw.action ?? '') as AuditAction,
    entityId: raw.entityId ? String(raw.entityId) : null,
    patientId: raw.patientId ? String(raw.patientId) : null,
    patientName: String(raw.patientName ?? ''),
    createdAt: String(raw.createdAt ?? ''),
  }
}

export function mapTreatmentPlan(raw: Record<string, unknown>): TreatmentPlan {
  const status = raw.status === 'paused' || raw.status === 'completed' ? raw.status : 'active'
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    patientId: String(raw.patientId),
    doctorId: String(raw.doctorId),
    focus: String(raw.focus ?? ''),
    goals: Array.isArray(raw.goals) ? raw.goals.map(String) : [],
    interventions: String(raw.interventions ?? ''),
    frequency: String(raw.frequency ?? ''),
    startDate: dateOnly(raw.startDate),
    reviewDate: dateOnly(raw.reviewDate),
    status: status as PlanStatus,
    notes: String(raw.notes ?? ''),
  }
}

export function mapPackage(raw: Record<string, unknown>): SessionPackage {
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    department: department(raw.department),
    name: String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    unit: raw.unit === 'pulses' ? 'pulses' : 'sessions',
    sessionCount: Number(raw.sessionCount ?? 0),
    pulseCount: Number(raw.pulseCount ?? 0),
    price: Number(raw.price ?? 0),
    validityDays: Number(raw.validityDays ?? 0),
    validityMonths: raw.validityMonths ? Number(raw.validityMonths) : null,
    serviceIds: Array.isArray(raw.serviceIds) ? raw.serviceIds.map(String) : [],
    active: Boolean(raw.active ?? true),
  }
}

export function mapPatientPackage(raw: Record<string, unknown>): PatientPackage {
  const status = raw.status === 'completed' || raw.status === 'expired' || raw.status === 'cancelled' ? raw.status : 'active'
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    packageId: String(raw.packageId),
    patientId: String(raw.patientId),
    purchasedOn: dateOnly(raw.purchasedOn),
    expiresOn: dateOnly(raw.expiresOn),
    unit: raw.unit === 'pulses' ? 'pulses' : 'sessions',
    sessionsTotal: Number(raw.sessionsTotal ?? 0),
    sessionsUsed: Number(raw.sessionsUsed ?? 0),
    pulsesTotal: Number(raw.pulsesTotal ?? 0),
    pulsesUsed: Number(raw.pulsesUsed ?? 0),
    status,
    invoiceId: raw.invoiceId ? String(raw.invoiceId) : null,
  }
}

export function mapPrescription(raw: Record<string, unknown>): Prescription {
  const items = Array.isArray(raw.items) ? (raw.items as Array<Partial<PrescriptionItem>>) : []
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    patientId: String(raw.patientId),
    doctorId: String(raw.doctorId),
    recordId: raw.recordId ? String(raw.recordId) : null,
    reference: String(raw.reference ?? ''),
    date: dateOnly(raw.date),
    items: items.map((item) => ({ ...emptyPrescriptionItem(), ...item })),
    diagnosis: String(raw.diagnosis ?? ''),
    notes: String(raw.notes ?? ''),
    status: raw.status === 'cancelled' ? 'cancelled' : 'active',
    cancelledAt: raw.cancelledAt ? String(raw.cancelledAt) : null,
    cancelReason: String(raw.cancelReason ?? ''),
  }
}

export function mapInvoiceStatus(raw: Record<string, unknown>): InvoiceStatus {
  const status = String(raw.status ?? '')
  if (status === 'paid') return 'paid'
  if (status === 'partial') return 'partial'
  if (status === 'void') return 'cancelled'
  if (status === 'draft') return 'unpaid'
  const dueOn = dateOnly(raw.dueOn)
  if (dueOn && dueOn < todayIso() && status === 'open') {
    return 'overdue'
  }
  return status === 'open' ? 'unpaid' : 'unpaid'
}

export function mapInvoice(raw: Record<string, unknown>): Invoice & { status?: InvoiceStatus; total?: number; voided?: boolean } {
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    patientId: String(raw.patientId),
    appointmentId: raw.appointmentId ? String(raw.appointmentId) : null,
    number: String(raw.number ?? ''),
    issuedOn: dateOnly(raw.issuedOn),
    dueOn: dateOnly(raw.dueOn),
    items: Array.isArray(raw.items)
      ? raw.items.map((item) => {
          const row = item as Record<string, unknown>
          return {
            descriptionKey: '',
            description: String(row.description ?? ''),
            quantity: Number(row.quantity ?? 1),
            unitPrice: Number(row.unitPrice ?? 0),
          }
        })
      : [],
    discount: Number(raw.discount ?? 0),
    currency: raw.currency === 'USD' ? 'USD' : 'EGP',
    voidReason: String(raw.voidReason ?? ''),
    status: mapInvoiceStatus(raw),
    voided: raw.status === 'void',
    total: Number(raw.total ?? 0),
    contractId: raw.contractId ? String(raw.contractId) : null,
    contractShare: Number(raw.contractShare ?? 0),
    coveragePercent: Number(raw.coveragePercent ?? 0),
    approvalNumber: String(raw.approvalNumber ?? ''),
    claim: (raw.claim as Invoice['claim']) ?? null,
  }
}

export function mapPayment(raw: Record<string, unknown>): Payment {
  return {
    id: String(raw.id),
    clinicId: String(raw.clinicId),
    invoiceId: String(raw.invoiceId),
    amount: Number(raw.amount ?? 0),
    method: (raw.method as Payment['method']) ?? 'cash',
    paidOn: dateOnly(raw.paidOn),
    kind: raw.kind === 'refund' ? 'refund' : 'payment',
    refundOf: raw.refundOf ? String(raw.refundOf) : null,
    fromDeposit: raw.fromDeposit === true,
    currency: raw.currency === 'USD' ? 'USD' : 'EGP',
    notes: String(raw.notes ?? ''),
  }
}

export function toApiStaffRole(role: StaffRole): string {
  if (role === 'clinic-admin') return 'admin'
  return role
}

export function fromApiStaffRole(role: string): StaffRole {
  if (role === 'owner' || role === 'admin') return 'clinic-admin'
  if (role === 'doctor' || role === 'psychiatrist' || role === 'therapist' || role === 'receptionist' || role === 'accountant') return role
  return 'receptionist'
}

export function mapStaff(raw: Record<string, unknown>): StaffMember {
  return {
    id: String(raw.id),
    userId: raw.userId ? String(raw.userId) : undefined,
    clinicId: String(raw.clinicId),
    firstName: String(raw.firstName ?? ''),
    lastName: String(raw.lastName ?? ''),
    email: String(raw.email ?? ''),
    phone: String(raw.phone ?? ''),
    role: fromApiStaffRole(String(raw.role ?? 'receptionist')),
    isOwner: raw.role === 'owner',
    status: (String(raw.status) === 'invited' ? 'invited' : 'active') as StaffStatus,
    awaitingAcceptance: Boolean(raw.awaitingAcceptance),
  }
}

/** A deposit goes with a new booking only; later it is changed on the visit. */
export function depositPayload(values: AppointmentFormValues) {
  return values.depositAmount > 0 ? { deposit: { amount: values.depositAmount, method: values.depositMethod } } : {}
}

export function appointmentPayload(values: AppointmentFormValues, specialtyId: string) {
  return {
    patientId: values.patientId,
    doctorId: values.doctorId,
    specialtyId,
    serviceId: values.serviceId,
    date: values.date,
    startTime: values.time,
    notes: values.reason,
    status: values.status,
    source: values.source,
    mode: values.mode,
    visitType: values.visitType,
    meetingUrl: values.mode === 'online' ? values.meetingUrl.trim() : '',
    payer: values.contractId ? 'contract' : 'cash',
    contractId: values.contractId || null,
    approvalNumber: values.contractId ? values.approvalNumber.trim() : '',
  }
}

const measureSeverities = ['minimal', 'mild', 'moderate', 'moderately-severe', 'severe']

export function mapMeasureResponse(raw: Record<string, unknown>): MeasureResponse {
  return {
    id: String(raw.id),
    patientId: String(raw.patientId),
    measure: raw.measure === 'gad7' ? 'gad7' : 'phq9',
    answers: Array.isArray(raw.answers) ? raw.answers.map(Number) : [],
    score: Number(raw.score ?? 0),
    severity: (measureSeverities.includes(String(raw.severity)) ? raw.severity : 'minimal') as MeasureSeverity,
    safetyAnswer: Number(raw.safetyAnswer ?? 0),
    takenOn: String(raw.takenOn ?? ''),
    source: raw.source === 'patient' ? 'patient' : 'clinician',
    recordedByName: String(raw.recordedByName ?? ''),
    notes: String(raw.notes ?? ''),
  }
}

export function mapMeasureRequest(raw: Record<string, unknown>): MeasureRequest {
  const status = String(raw.status)
  return {
    id: String(raw.id),
    patientId: String(raw.patientId),
    measures: (Array.isArray(raw.measures) ? raw.measures : []).filter((item): item is MeasureId => measureIds.includes(item as MeasureId)),
    expiresAt: String(raw.expiresAt ?? ''),
    createdByName: String(raw.createdByName ?? ''),
    createdAt: String(raw.createdAt ?? ''),
    completedAt: raw.completedAt ? String(raw.completedAt) : null,
    status: (['open', 'completed', 'expired', 'cancelled'].includes(status) ? status : 'expired') as MeasureRequest['status'],
    ...(typeof raw.token === 'string' ? { token: raw.token } : {}),
  }
}
