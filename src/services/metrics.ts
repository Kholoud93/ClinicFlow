import { format, startOfMonth, subDays, subMonths } from 'date-fns'
import type { Appointment } from '../types/appointment.types.ts'
import type { Payment } from '../types/billing.types.ts'
import type { ClinicService } from '../types/catalog.types.ts'
import type { Clinic } from '../types/clinic.types.ts'
import type { Doctor } from '../types/doctor.types.ts'
import type { ReportRange, DashboardSummary, ReportSummary } from '../types/dashboard.types.ts'
import type { Patient } from '../types/patient.types.ts'
import type { Activity } from '../types/common.types.ts'
import { isoDate, parseDateOnly, todayIso } from '../utils/formatDate.ts'
import { fullName } from '../utils/people.ts'

export type MetricsSnapshot = {
  clinic: Clinic
  patients: Patient[]
  doctors: Doctor[]
  appointments: Appointment[]
  payments: Payment[]
  services: ClinicService[]
  activities: Activity[]
}

function patientName(data: MetricsSnapshot, id: string): string {
  const patient = data.patients.find((item) => item.id === id)
  return patient ? fullName(patient) : ''
}

function doctorName(data: MetricsSnapshot, id: string): string {
  const doctor = data.doctors.find((item) => item.id === id)
  return doctor ? fullName(doctor) : ''
}

function inRange(value: string, start: Date, end: Date): boolean {
  const date = parseDateOnly(value)
  return date.getTime() >= start.getTime() && date.getTime() <= end.getTime()
}

export function buildDashboard(data: MetricsSnapshot): DashboardSummary {
  const patients = data.patients
  const doctors = data.doctors
  const appointments = data.appointments
  const payments = data.payments
  const today = new Date()
  const todayKey = todayIso()
  const monthKey = format(today, 'yyyy-MM')

  const appointmentTrend = Array.from({ length: 7 }, (_, index) => {
    const date = isoDate(subDays(today, 6 - index))
    return {
      date,
      value: appointments.filter((item) => item.date === date && item.status !== 'cancelled').length,
    }
  })

  const revenueTrend = Array.from({ length: 6 }, (_, index) => {
    const month = format(startOfMonth(subMonths(today, 5 - index)), 'yyyy-MM')
    return {
      date: month,
      value: payments
        .filter((item) => item.paidOn.startsWith(month))
        .reduce((sum, item) => sum + item.amount, 0),
    }
  })

  const upcoming = appointments
    .filter(
      (item) =>
        item.date >= todayKey && (item.status === 'pending' || item.status === 'confirmed'),
    )
    .sort((left, right) => `${left.date}T${left.time}`.localeCompare(`${right.date}T${right.time}`))
    .slice(0, 5)
    .map((item) => ({
      id: item.id,
      patientName: patientName(data, item.patientId),
      doctorName: doctorName(data, item.doctorId),
      date: item.date,
      time: item.time,
      status: item.status,
    }))

  return {
    clinicName: data.clinic.name,
    totalPatients: patients.length,
    todayAppointments: appointments.filter((item) => item.date === todayKey && item.status !== 'cancelled').length,
    totalDoctors: doctors.filter((item) => item.status === 'active').length,
    monthRevenue: payments
      .filter((item) => item.paidOn.startsWith(monthKey))
      .reduce((sum, item) => sum + item.amount, 0),
    appointmentTrend,
    revenueTrend,
    upcoming,
    activities: [...data.activities]
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 6),
  }
}

export function buildReport(data: MetricsSnapshot, range: ReportRange): ReportSummary {
  const days = range === '30d' ? 30 : range === '90d' ? 90 : 180
  const end = new Date()
  end.setHours(0, 0, 0, 0)
  const start = subDays(end, days - 1)
  const patients = data.patients
  const appointments = data.appointments.filter((item) => inRange(item.date, start, end))
  const payments = data.payments.filter((item) => inRange(item.paidOn, start, end))
  const services = data.services
  const statuses = ['pending', 'confirmed', 'completed', 'cancelled', 'no-show']
  const completed = appointments.filter((item) => item.status === 'completed').length
  const counted = appointments.filter((item) => item.status !== 'cancelled').length
  const monthCount = range === '30d' ? 1 : range === '90d' ? 3 : 6

  const revenueTrend = Array.from({ length: monthCount }, (_, index) => {
    const month = format(startOfMonth(subMonths(end, monthCount - 1 - index)), 'yyyy-MM')
    return {
      date: month,
      value: payments
        .filter((item) => item.paidOn.startsWith(month))
        .reduce((sum, item) => sum + item.amount, 0),
    }
  })

  const topServices = services
    .map((service) => {
      const count = appointments.filter((item) => item.serviceId === service.id && item.status !== 'cancelled').length
      return {
        nameKey: service.nameKey,
        name: service.name,
        count,
        revenue: count * service.price,
      }
    })
    .filter((item) => item.count > 0)
    .sort((left, right) => right.count - left.count)
    .slice(0, 5)

  return {
    revenueTrend,
    appointmentsByStatus: statuses.map((status) => ({
      status,
      value: appointments.filter((item) => item.status === status).length,
    })),
    patientsByStatus: [
      { status: 'active', value: patients.filter((item) => item.status === 'active').length },
      { status: 'inactive', value: patients.filter((item) => item.status === 'inactive').length },
    ],
    topServices,
    revenue: payments.reduce((sum, item) => sum + item.amount, 0),
    appointments: appointments.length,
    newPatients: patients.filter((item) => inRange(item.createdAt, start, end)).length,
    completionRate: counted === 0 ? 0 : Math.round((completed / counted) * 100),
  }
}
