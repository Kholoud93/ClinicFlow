import type { DashboardSummary } from '../types/dashboard.types.ts'

export function buildDashboardStats(): DashboardSummary {
  return {
    clinicName: '',
    totalPatients: 0,
    todayAppointments: 0,
    totalDoctors: 0,
    monthRevenue: 0,
    appointmentTrend: [],
    revenueTrend: [],
    upcoming: [],
    activities: [],
  }
}

export const mockDashboardStats = buildDashboardStats()
