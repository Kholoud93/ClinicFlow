import { PAYMENT_METHODS } from '../../constants/roles.js'
import { Appointment } from '../appointments/appointment.model.js'
import { openUntil } from '../appointments/open-until.js'
import { Expense } from '../finance/expense.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Patient } from '../patients/patient.model.js'
import { CreditEntry } from '../payments/credit.model.js'
import { Payment } from '../payments/payment.model.js'
import { Service } from '../services/service.model.js'
import { addDays, clinicNow, clinicToday } from '../../utils/clinic-time.js'

// Refunds count against income on the day they are given.
const SIGNED_AMOUNT = { $cond: [{ $eq: ['$kind', 'refund'] }, { $multiply: ['$amount', -1] }, '$amount'] }

export const REPORT_RANGES = { '30d': 30, '90d': 90, '180d': 180 }
const APPOINTMENT_STATUSES = ['pending', 'confirmed', 'arrived', 'in-session', 'completed', 'cancelled', 'no-show']

/** 'YYYY-MM' of the month `back` months before the given date. */
function monthKey(today, back = 0) {
  const date = new Date(`${today.slice(0, 7)}-01T00:00:00.000Z`)
  date.setUTCMonth(date.getUTCMonth() - back)
  return date.toISOString().slice(0, 7)
}

/** The real instant at which a clinic-local day starts (for createdAt timestamps). */
function startOfClinicDay(timezone, day) {
  const now = new Date()
  const offset = clinicNow(timezone, now).getTime() - now.getTime()
  return new Date(new Date(`${day}T00:00:00.000Z`).getTime() - offset)
}

/** Revenue figures are in pounds; dollar payments are reported on their own in finance. */
const IN_POUNDS = { currency: { $ne: 'USD' } }

/** Money in per month; `from`/`to` (YYYY-MM-DD) clip the first and last month to a range. */
async function revenueByMonth(clinicId, months, { from = `${months[0]}-01`, to = `${months.at(-1)}-31` } = {}) {
  const rows = await Payment.aggregate([
    { $match: { clinicId, paidOn: { $gte: from, $lte: to }, ...IN_POUNDS } },
    { $group: { _id: { $substrBytes: ['$paidOn', 0, 7] }, value: { $sum: SIGNED_AMOUNT } } },
  ])
  const byMonth = new Map(rows.map((row) => [row._id, row.value]))
  return months.map((date) => ({ date, value: byMonth.get(date) ?? 0 }))
}

function fullName(person) {
  return person ? `${person.firstName} ${person.lastName}`.trim() : ''
}

/**
 * The next visits still to come. Today's arrival-order visits are filed at the
 * opening time but stay to come until the clinician's day closes.
 */
async function nextOpenVisits(clinic, mine, today) {
  const now = clinicNow(clinic.timezone)
  const open = { clinicId: clinic._id, ...mine, status: { $in: ['pending', 'confirmed'] } }
  const load = (filter, limit) => {
    const query = Appointment.find(filter).sort({ startAt: 1 })
    if (limit) query.limit(limit)
    return query.populate('patientId', 'firstName lastName').populate('doctorId', 'firstName lastName')
  }
  // Fetched apart, so a day of arrival-order visits left open after closing can't
  // crowd the visits still to come out of the list.
  const [coming, arrivalToday] = await Promise.all([
    load({ ...open, startAt: { $gte: now } }, 5),
    load({ ...open, byArrival: true, date: today, startAt: { $lt: now } }),
  ])
  const until = await openUntil(clinic._id, arrivalToday)
  return [...arrivalToday.filter((item) => until(item) > now), ...coming]
    .sort((a, b) => a.startAt - b.startAt)
    .slice(0, 5)
}

/**
 * Home-page figures. Revenue is only included for billing roles, and the
 * upcoming visits (with patient names) only for staff who work with patients.
 */
export async function dashboard(clinic, { revenue, upcoming, own = null }) {
  const clinicId = clinic._id
  // For a clinician: only their patients and their appointments.
  const mine = own ? { doctorId: own.doctorId } : {}
  const today = clinicToday(clinic.timezone)
  const week = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6))
  const months = Array.from({ length: 6 }, (_, index) => monthKey(today, 5 - index))

  const [totalPatients, todayAppointments, totalDoctors, perDay, revenueTrend, nextVisits] = await Promise.all([
    Patient.countDocuments({ clinicId, deletedAt: null, ...(own ? { _id: { $in: own.patientIds } } : {}) }),
    Appointment.countDocuments({ clinicId, ...mine, date: today, status: { $ne: 'cancelled' } }),
    Doctor.countDocuments({ clinicId, status: 'active' }),
    Appointment.aggregate([
      { $match: { clinicId, ...mine, date: { $gte: week[0], $lte: today }, status: { $ne: 'cancelled' } } },
      { $group: { _id: '$date', value: { $sum: 1 } } },
    ]),
    revenue ? revenueByMonth(clinicId, months) : null,
    upcoming ? nextOpenVisits(clinic, mine, today) : [],
  ])

  const byDay = new Map(perDay.map((row) => [row._id, row.value]))
  return {
    clinicName: clinic.name,
    totalPatients,
    todayAppointments,
    totalDoctors,
    monthRevenue: revenueTrend ? revenueTrend.at(-1).value : null,
    appointmentTrend: week.map((date) => ({ date, value: byDay.get(date) ?? 0 })),
    revenueTrend,
    upcoming: nextVisits.map((item) => ({
      id: item._id.toString(),
      patientName: fullName(item.patientId),
      doctorName: fullName(item.doctorId),
      date: item.date,
      time: item.startAt.toISOString().slice(11, 16),
      status: item.status,
    })),
  }
}

/**
 * One day at the clinic, for the owner's end-of-day message: visits by
 * outcome and by clinician, money taken in by method, expenses, new patients
 * and how the next day looks.
 */
export async function daySummary(clinic, date) {
  const clinicId = clinic._id
  const tomorrow = addDays(date, 1)
  const dayStart = startOfClinicDay(clinic.timezone, date)
  const dayEnd = startOfClinicDay(clinic.timezone, tomorrow)

  const [visits, money, credits, expenses, newPatients, next] = await Promise.all([
    Appointment.find({ clinicId, date }).select('status doctorId').populate('doctorId', 'firstName lastName'),
    Payment.aggregate([
      { $match: { clinicId, paidOn: date, method: { $in: PAYMENT_METHODS }, ...IN_POUNDS } },
      { $group: { _id: '$method', value: { $sum: SIGNED_AMOUNT } } },
    ]),
    // Deposits taken (and given back) at the desk are money in too, as the cash drawer counts them.
    CreditEntry.aggregate([
      { $match: { clinicId, date } },
      { $group: { _id: '$method', value: { $sum: { $cond: [{ $eq: ['$kind', 'deposit'] }, '$amount', { $multiply: ['$amount', -1] }] } } } },
    ]),
    Expense.aggregate([{ $match: { clinicId, paidOn: date } }, { $group: { _id: null, value: { $sum: '$amount' } } }]),
    Patient.countDocuments({ clinicId, deletedAt: null, createdAt: { $gte: dayStart, $lt: dayEnd } }),
    Appointment.find({ clinicId, date: tomorrow, status: { $in: ['pending', 'confirmed'] } }).sort({ startAt: 1 }).select('startTime'),
  ])

  const statuses = Object.fromEntries(APPOINTMENT_STATUSES.map((status) => [status, 0]))
  const perDoctor = new Map()
  for (const visit of visits) {
    statuses[visit.status] += 1
    if (visit.status !== 'completed') continue
    const key = String(visit.doctorId?._id ?? visit.doctorId)
    const row = perDoctor.get(key) ?? { doctorId: key, name: fullName(visit.doctorId), completed: 0 }
    row.completed += 1
    perDoctor.set(key, row)
  }
  const byMethod = Object.fromEntries(PAYMENT_METHODS.map((method) => [method, 0]))
  for (const row of [...money, ...credits]) {
    if (row._id in byMethod) byMethod[row._id] = Math.round((byMethod[row._id] + row.value) * 100) / 100
  }
  const income = Math.round(Object.values(byMethod).reduce((sum, value) => sum + value, 0) * 100) / 100
  const spent = expenses[0]?.value ?? 0

  return {
    date,
    visits: {
      booked: visits.length - statuses.cancelled,
      completed: statuses.completed,
      noShow: statuses['no-show'],
      cancelled: statuses.cancelled,
      // Booked for the day but never checked in or marked.
      open: statuses.pending + statuses.confirmed,
    },
    doctors: [...perDoctor.values()].sort((a, b) => b.completed - a.completed),
    income,
    byMethod,
    expenses: spent,
    net: Math.round((income - spent) * 100) / 100,
    newPatients,
    tomorrow: { date: tomorrow, booked: next.length, firstTime: next[0]?.startTime ?? null },
  }
}

/** Figures for the last 30, 90 or 180 days at the clinic. */
export async function summary(clinic, range) {
  const clinicId = clinic._id
  const days = REPORT_RANGES[range]
  const end = clinicToday(clinic.timezone)
  const start = addDays(end, -(days - 1))
  // Every calendar month the range touches, so the chart adds up to the total.
  const monthIndex = (date) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7))
  const monthCount = monthIndex(end) - monthIndex(start) + 1
  const months = Array.from({ length: monthCount }, (_, index) => monthKey(end, monthCount - 1 - index))
  const inRange = { $gte: start, $lte: end }

  const [byStatus, patientsByStatus, newPatients, revenueRows, trend, services] = await Promise.all([
    Appointment.aggregate([
      { $match: { clinicId, date: inRange } },
      { $group: { _id: '$status', value: { $sum: 1 } } },
    ]),
    Patient.aggregate([{ $match: { clinicId, deletedAt: null } }, { $group: { _id: '$status', value: { $sum: 1 } } }]),
    Patient.countDocuments({ clinicId, deletedAt: null, createdAt: { $gte: startOfClinicDay(clinic.timezone, start) } }),
    Payment.aggregate([
      { $match: { clinicId, paidOn: inRange, ...IN_POUNDS } },
      { $group: { _id: null, value: { $sum: SIGNED_AMOUNT } } },
    ]),
    revenueByMonth(clinicId, months, { from: start, to: end }),
    Appointment.aggregate([
      { $match: { clinicId, date: inRange, status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: '$serviceId',
          count: { $sum: 1 },
          // Revenue is estimated from what was done and charged: completed visits not
          // drawn from a package, plus the pulses their packages didn't cover.
          charged: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'completed'] }, { $not: ['$patientPackageId'] }] }, 1, 0] } },
          extraPulses: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'completed'] },
                { $max: [0, { $subtract: [{ $ifNull: ['$pulses', 0] }, { $sum: { $ifNull: ['$pulseDraws.pulses', []] } }] }] },
                0,
              ],
            },
          },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 5 },
      { $lookup: { from: Service.collection.name, localField: '_id', foreignField: '_id', as: 'service' } },
      { $unwind: '$service' },
    ]),
  ])

  const statusCount = new Map(byStatus.map((row) => [row._id, row.value]))
  const appointments = byStatus.reduce((sum, row) => sum + row.value, 0)
  const completed = statusCount.get('completed') ?? 0
  const counted = appointments - (statusCount.get('cancelled') ?? 0)
  const patientCount = new Map(patientsByStatus.map((row) => [row._id, row.value]))

  return {
    range,
    from: start,
    to: end,
    revenue: revenueRows[0]?.value ?? 0,
    // One bar per calendar month, counting only the days inside the range,
    // so the bars add up to `revenue`.
    revenueTrend: trend,
    appointments,
    appointmentsByStatus: APPOINTMENT_STATUSES.map((status) => ({ status, value: statusCount.get(status) ?? 0 })),
    patientsByStatus: ['active', 'inactive'].map((status) => ({ status, value: patientCount.get(status) ?? 0 })),
    newPatients,
    completionRate: counted === 0 ? 0 : Math.round((completed / counted) * 100),
    topServices: services.map((row) => ({
      id: row._id.toString(),
      name: row.service.name,
      count: row.count,
      // An estimate at today's list price for the visits done (not no-shows or ones still to
      // come), in the service's own currency (a dollar service is never added to pounds);
      // invoices hold what was charged.
      revenue: Math.round((row.charged * (row.service.price ?? 0) + row.extraPulses * (row.service.pricePerPulse ?? 0)) * 100) / 100,
      currency: row.service.currency === 'USD' ? 'USD' : 'EGP',
    })),
  }
}
