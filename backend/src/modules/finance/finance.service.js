import { APPOINTMENT_STATUS, INVOICE_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Invoice, invoiceTotals } from '../invoices/invoice.model.js'
import { PatientPackage, SessionPackage } from '../packages/package.model.js'
import { Payment } from '../payments/payment.model.js'
import { Expense, EXPENSE_CATEGORIES } from './expense.model.js'

const round = (value) => Math.round(value * 100) / 100

export async function listExpenses(clinicId, { from, to }) {
  const items = await Expense.find({ clinicId, paidOn: { $gte: from, $lte: to } }).sort({ paidOn: -1, createdAt: -1 })
  return items.map((item) => item.toSafeObject())
}

export async function createExpense(clinicId, input) {
  const expense = await Expense.create({ ...input, clinicId })
  return expense.toSafeObject()
}

export async function updateExpense(clinicId, expenseId, input) {
  const expense = await Expense.findOne({ _id: expenseId, clinicId })
  if (!expense) throw new ApiError(404, 'Expense not found')
  Object.assign(expense, input)
  await expense.save()
  return expense.toSafeObject()
}

export async function deleteExpense(clinicId, expenseId) {
  const expense = await Expense.findOne({ _id: expenseId, clinicId })
  if (!expense) throw new ApiError(404, 'Expense not found')
  await expense.deleteOne()
  return { id: expenseId }
}

/** Money in (payments less refunds), money out (expenses), and what is left, for a period. */
export async function profit(clinicId, { from, to }) {
  const range = { $gte: from, $lte: to }
  const [payments, expenses] = await Promise.all([
    Payment.find({ clinicId, paidOn: range }).select('amount kind'),
    Expense.aggregate([
      { $match: { clinicId, paidOn: range } },
      { $group: { _id: '$category', value: { $sum: '$amount' } } },
    ]),
  ])
  const received = payments.filter((item) => item.kind !== 'refund').reduce((sum, item) => sum + item.amount, 0)
  const refunded = payments.filter((item) => item.kind === 'refund').reduce((sum, item) => sum + item.amount, 0)
  const byCategory = new Map(expenses.map((row) => [row._id, row.value]))
  const spent = expenses.reduce((sum, row) => sum + row.value, 0)
  return {
    from,
    to,
    received: round(received),
    refunded: round(refunded),
    income: round(received - refunded),
    expenses: round(spent),
    expensesByCategory: EXPENSE_CATEGORIES.map((category) => ({ category, value: round(byCategory.get(category) ?? 0) })).filter(
      (row) => row.value > 0,
    ),
    net: round(received - refunded - spent),
  }
}

export async function setShare(clinicId, doctorId, share) {
  const doctor = await Doctor.findOne({ _id: doctorId, clinicId })
  if (!doctor) throw new ApiError(404, 'Doctor not found')
  doctor.share = { type: share.type, value: share.type === 'none' ? 0 : share.value }
  await doctor.save()
  return { doctorId, share: doctor.share }
}

/**
 * What each clinician earned from the sessions they completed in a period.
 * A session's value is what its invoice charges after discount; for a
 * package session it is the package invoice (or list price) split evenly
 * across its sessions; for a laser session, the pulses it took from a pulse
 * package at that package's price per pulse, plus its own invoice for any
 * extra pulses. Sessions not yet invoiced are counted but valued at 0
 * until they are, so the report never pays on money not charged.
 */
export async function earnings(clinicId, { from, to }) {
  const [doctors, sessions] = await Promise.all([
    Doctor.find({ clinicId }).select('firstName lastName share status'),
    Appointment.find({ clinicId, status: APPOINTMENT_STATUS.COMPLETED, date: { $gte: from, $lte: to } }).select(
      'doctorId patientPackageId pulseDraws',
    ),
  ])

  const [invoices, enrollments] = await Promise.all([
    Invoice.find({ clinicId, appointmentId: { $in: sessions.map((item) => item._id) }, status: { $ne: INVOICE_STATUS.VOID } }),
    PatientPackage.find({
      clinicId,
      _id: { $in: [...sessions.map((item) => item.patientPackageId).filter(Boolean), ...sessions.flatMap((item) => (item.pulseDraws ?? []).map((draw) => draw.enrollmentId))] },
    }),
  ])
  const [packageInvoices, packages] = await Promise.all([
    Invoice.find({ clinicId, _id: { $in: enrollments.map((item) => item.invoiceId).filter(Boolean) }, status: { $ne: INVOICE_STATUS.VOID } }),
    SessionPackage.find({ clinicId, _id: { $in: enrollments.map((item) => item.packageId) } }),
  ])
  const invoiceBySession = new Map(invoices.map((item) => [item.appointmentId.toString(), invoiceTotals(item).total]))
  const packageInvoiceTotal = new Map(packageInvoices.map((item) => [item._id.toString(), invoiceTotals(item).total]))
  const packagePrice = new Map(packages.map((item) => [item._id.toString(), item.price]))
  // What one session (or, for a pulse package, one pulse) of each package is worth.
  const perUnitOfEnrollment = new Map(
    enrollments.map((item) => {
      const total = item.invoiceId ? packageInvoiceTotal.get(item.invoiceId.toString()) : undefined
      const units = item.unit === 'pulses' ? item.pulsesTotal : item.sessionsTotal
      return [item._id.toString(), units > 0 ? (total ?? packagePrice.get(item.packageId.toString()) ?? 0) / units : 0]
    }),
  )

  const rows = new Map(
    doctors.map((doctor) => [
      doctor._id.toString(),
      {
        doctorId: doctor._id.toString(),
        name: `${doctor.firstName} ${doctor.lastName}`.trim(),
        share: { type: doctor.share?.type ?? 'none', value: doctor.share?.value ?? 0 },
        sessions: 0,
        unbilledSessions: 0,
        revenue: 0,
        earned: 0,
      },
    ]),
  )
  for (const session of sessions) {
    const row = rows.get(session.doctorId.toString())
    if (!row) continue
    let value = null
    if (session.patientPackageId) value = perUnitOfEnrollment.get(session.patientPackageId.toString()) ?? null
    else {
      const draws = session.pulseDraws ?? []
      const fromPackages = draws.reduce((sum, draw) => sum + draw.pulses * (perUnitOfEnrollment.get(draw.enrollmentId.toString()) ?? 0), 0)
      const invoiced = invoiceBySession.get(session._id.toString())
      if (draws.length || invoiced !== undefined) value = fromPackages + (invoiced ?? 0)
    }
    row.sessions += 1
    if (value === null) {
      row.unbilledSessions += 1
      continue
    }
    row.revenue += value
    if (row.share.type === 'percent') row.earned += (value * row.share.value) / 100
  }
  for (const row of rows.values()) {
    // Like a percent share, a fixed one is paid only on sessions that were charged.
    if (row.share.type === 'fixed') row.earned = row.share.value * (row.sessions - row.unbilledSessions)
    row.revenue = round(row.revenue)
    row.earned = round(row.earned)
  }
  const list = [...rows.values()].filter((row) => row.sessions > 0 || row.share.type !== 'none')
  return {
    from,
    to,
    clinicians: list.sort((a, b) => b.earned - a.earned || a.name.localeCompare(b.name)),
    totalEarned: round(list.reduce((sum, row) => sum + row.earned, 0)),
  }
}

/** Money in, money out and what is left for each month of a year, counted the same way as profit(). */
export async function yearly(clinicId, year) {
  const range = { $gte: `${year}-01-01`, $lte: `${year}-12-31` }
  const month = { $substrBytes: ['$paidOn', 0, 7] }
  const [payments, expenses] = await Promise.all([
    Payment.aggregate([
      { $match: { clinicId, paidOn: range } },
      {
        $group: {
          _id: month,
          received: { $sum: { $cond: [{ $eq: ['$kind', 'refund'] }, 0, '$amount'] } },
          refunded: { $sum: { $cond: [{ $eq: ['$kind', 'refund'] }, '$amount', 0] } },
        },
      },
    ]),
    Expense.aggregate([{ $match: { clinicId, paidOn: range } }, { $group: { _id: month, value: { $sum: '$amount' } } }]),
  ])
  const income = new Map(payments.map((row) => [row._id, row.received - row.refunded]))
  const spent = new Map(expenses.map((row) => [row._id, row.value]))
  const months = Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, '0')}`
    const monthIncome = income.get(key) ?? 0
    const monthExpenses = spent.get(key) ?? 0
    return { month: key, income: round(monthIncome), expenses: round(monthExpenses), net: round(monthIncome - monthExpenses) }
  })
  const total = (field) => round(months.reduce((sum, row) => sum + row[field], 0))
  return { year, months, income: total('income'), expenses: total('expenses'), net: total('net') }
}
