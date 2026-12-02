import type { Activity } from './common.types.ts'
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
  monthRevenue: number
  appointmentTrend: DatedValue[]
  revenueTrend: DatedValue[]
  upcoming: UpcomingVisit[]
  activities: Activity[]
}

export type StatusCount = {
  status: string
  value: number
}

export type ServiceStat = {
  nameKey: string
  name: string
  count: number
  revenue: number
}

export type ReportSummary = {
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
