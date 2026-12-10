import { APPOINTMENT_STATUS, CLINIC_ROLE, INVOICE_STATUS, MEMBERSHIP_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Membership } from '../memberships/membership.model.js'
import { User } from '../users/user.model.js'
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
  // What the clinic owes its clinicians and staff for the period's sessions.
  const split = await earnings(clinicId, { from, to })
  const net = received - refunded - spent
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
    net: round(net),
    clinicianPay: split.totalEarned,
    staffPay: split.totalStaff,
    netAfterPay: round(net - split.totalEarned - split.totalStaff),
  }
}

/** The active members a staff cut can go to, with their cut (0 when none). */
export async function staffCuts(clinicId) {
  const [clinic, members] = await Promise.all([
    Clinic.findById(clinicId).select('+staffCuts'),
    Membership.find({ clinicId, status: MEMBERSHIP_STATUS.ACTIVE, role: { $ne: CLINIC_ROLE.OWNER } }).select('userId role'),
  ])
  const users = await User.find({ _id: { $in: members.map((item) => item.userId) } }).select('fullName')
  const names = new Map(users.map((user) => [user._id.toString(), user.fullName]))
  const amounts = new Map((clinic?.staffCuts ?? []).map((cut) => [cut.userId.toString(), cut.amount]))
  return members
    .map((member) => ({ userId: member.userId.toString(), name: names.get(member.userId.toString()) ?? '', role: member.role, amount: amounts.get(member.userId.toString()) ?? 0 }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
}

/** Saves each member's cut per session; members not listed keep none. */
export async function setStaffCuts(clinicId, cuts) {
  const members = await Membership.find({ clinicId, status: MEMBERSHIP_STATUS.ACTIVE, userId: { $in: cuts.map((cut) => cut.userId) } }).select('userId')
  const allowed = new Set(members.map((item) => item.userId.toString()))
  if (cuts.some((cut) => !allowed.has(cut.userId))) {
    throw new ApiError(400, 'A staff cut can only go to an active member of this clinic')
  }
  await Clinic.updateOne({ _id: clinicId }, { $set: { staffCuts: cuts.filter((cut) => cut.amount > 0) } })
  return staffCuts(clinicId)
}

/** The doctor profiles that are the owner's own (linked to an owner account, or sharing its email). */
async function ownerDoctorIds(clinicId, doctors) {
  const owners = await Membership.find({ clinicId, role: CLINIC_ROLE.OWNER, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
  const ownerIds = new Set(owners.map((item) => item.userId.toString()))
  const emails = new Set((await User.find({ _id: { $in: [...ownerIds] } }).select('email')).map((user) => user.email.toLowerCase()))
  return new Set(
    doctors
      .filter((doctor) => (doctor.userId && ownerIds.has(doctor.userId.toString())) || (doctor.email && emails.has(doctor.email.toLowerCase())))
      .map((doctor) => doctor._id.toString()),
  )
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
  const [doctors, sessions, cuts] = await Promise.all([
    Doctor.find({ clinicId }).select('firstName lastName share status userId email'),
    Appointment.find({ clinicId, status: APPOINTMENT_STATUS.COMPLETED, date: { $gte: from, $lte: to } }).select(
      'doctorId patientPackageId pulseDraws',
    ),
    staffCuts(clinicId),
  ])
  const paidCuts = cuts.filter((cut) => cut.amount > 0)
  const cutPerSession = paidCuts.reduce((sum, cut) => sum + cut.amount, 0)
  const owners = await ownerDoctorIds(clinicId, doctors)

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
        isOwner: owners.has(doctor._id.toString()),
        sessions: 0,
        unbilledSessions: 0,
        revenue: 0,
        earned: 0,
        staffCuts: 0,
        clinicNet: 0,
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
    // The clinic keeps its fixed part; the clinician takes the rest after the staff's cuts.
    if (row.share.type === 'clinic-fixed') row.earned += Math.max(0, value - row.share.value - cutPerSession)
  }
  for (const row of rows.values()) {
    // Like a percent share, a fixed one is paid only on sessions that were charged.
    if (row.share.type === 'fixed') row.earned = row.share.value * (row.sessions - row.unbilledSessions)
    // Staff cuts, like clinicians' pay, are only on sessions that were charged.
    row.staffCuts = cutPerSession * (row.sessions - row.unbilledSessions)
    row.revenue = round(row.revenue)
    row.earned = round(row.earned)
    row.staffCuts = round(row.staffCuts)
    row.clinicNet = round(row.revenue - row.earned - row.staffCuts)
  }
  const list = [...rows.values()].filter((row) => row.sessions > 0 || row.share.type !== 'none' || row.isOwner)
  const chargedSessions = list.reduce((sum, row) => sum + row.sessions - row.unbilledSessions, 0)
  const staff = paidCuts.map((cut) => ({ ...cut, sessions: chargedSessions, earned: round(cut.amount * chargedSessions) }))
  const total = (field) => round(list.reduce((sum, row) => sum + row[field], 0))
  return {
    from,
    to,
    clinicians: list.sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || b.clinicNet - a.clinicNet || a.name.localeCompare(b.name)),
    staff,
    totalRevenue: total('revenue'),
    totalEarned: total('earned'),
    totalStaff: round(staff.reduce((sum, row) => sum + row.earned, 0)),
    clinicNet: total('clinicNet'),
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
