import type { AppointmentStatus } from './appointment.types.ts'

export type DatedValue = {
  date: string
  value: number
}

export type UpcomingVisit = {
  id: string
  patientName: string
  doctorName: string
  date: string
  time: string
  status: AppointmentStatus
}

export type DashboardSummary = {
  clinicName: string
  totalPatients: number
  todayAppointments: number
  totalDoctors: number
  /** null when the viewer's role doesn't include billing. */
  monthRevenue: number | null
  appointmentTrend: DatedValue[]
  revenueTrend: DatedValue[] | null
  upcoming: UpcomingVisit[]
}

export type StatusCount = {
  status: string
  value: number
}

export type ServiceStat = {
  id: string
  name: string
  count: number
  revenue: number
  /** The service's currency: its revenue is shown in it, never added to pounds. */
  currency?: 'EGP' | 'USD'
}

export type ReportSummary = {
  range: ReportRange
  from: string
  to: string
  revenueTrend: DatedValue[]
  appointmentsByStatus: StatusCount[]
  patientsByStatus: StatusCount[]
  topServices: ServiceStat[]
  revenue: number
  appointments: number
  newPatients: number
  completionRate: number
}

export type ReportRange = '30d' | '90d' | '180d'
