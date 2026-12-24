import { APPOINTMENT_STATUS, CLINIC_ROLE, INVOICE_STATUS, MEMBERSHIP_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Membership } from '../memberships/membership.model.js'
import { User } from '../users/user.model.js'
import { Invoice, invoiceTotals } from '../invoices/invoice.model.js'
import { Patient } from '../patients/patient.model.js'
import { PatientPackage, SessionPackage } from '../packages/package.model.js'
import { Payment } from '../payments/payment.model.js'
import { Expense, EXPENSE_CATEGORIES } from './expense.model.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'

// Dermatology, cosmetic and laser specialties, by name (as the app tells an aesthetic clinic).
const AESTHETIC_NAME = /جلد|تجميل|ليزر|بشر[ةه]|derma|skin|aesthetic|cosmetic|laser/i

/** An aesthetic clinic pays its doctors on the money it has collected, not on what it billed. */
export async function paysOnCollected(clinicId) {
  const specialties = await Specialty.find({ clinicId, deletedAt: null }).select('name')
  return specialties.some((item) => AESTHETIC_NAME.test(item.name))
}

/** What each invoice has collected so far: its payments less their refunds. */
async function collectedByInvoice(clinicId, invoiceIds) {
  if (!invoiceIds.length) return new Map()
  const payments = await Payment.find({ clinicId, invoiceId: { $in: invoiceIds } }).select('invoiceId amount kind')
  const paid = new Map()
  for (const item of payments) {
    const key = item.invoiceId.toString()
    paid.set(key, (paid.get(key) ?? 0) + (item.kind === 'refund' ? -item.amount : item.amount))
  }
  return paid
}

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
    Payment.find({ clinicId, paidOn: range }).select('amount kind currency'),
    Expense.aggregate([
      { $match: { clinicId, paidOn: range } },
      { $group: { _id: '$category', value: { $sum: '$amount' } } },
    ]),
  ])
  // Pounds and dollars are never added together: dollars are reported on their own.
  const sum = (currency, kind) =>
    payments.filter((item) => (item.currency ?? 'EGP') === currency && (item.kind === 'refund') === (kind === 'refund')).reduce((total, item) => total + item.amount, 0)
  const received = sum('EGP', 'payment')
  const refunded = sum('EGP', 'refund')
  const usdIncome = sum('USD', 'payment') - sum('USD', 'refund')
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
    usd: {
      income: round(usdIncome),
      clinicianPay: split.usd.totalEarned,
      netAfterPay: round(usdIncome - split.usd.totalEarned),
    },
  }
}

/** The members a staff cut can go to, with their cut (0 when none): also those added but not signed in yet. */
const CUT_STATUSES = [MEMBERSHIP_STATUS.ACTIVE, MEMBERSHIP_STATUS.INVITED]
const CLINICIAN_ROLES = new Set([CLINIC_ROLE.DOCTOR, CLINIC_ROLE.PSYCHIATRIST, CLINIC_ROLE.THERAPIST])

export async function staffCuts(clinicId) {
  const [clinic, members] = await Promise.all([
    Clinic.findById(clinicId).select('+staffCuts'),
    Membership.find({ clinicId, status: { $in: CUT_STATUSES }, role: { $ne: CLINIC_ROLE.OWNER } }).select('userId role'),
  ])
  const users = await User.find({ _id: { $in: members.map((item) => item.userId) } }).select('fullName')
  const names = new Map(users.map((user) => [user._id.toString(), user.fullName]))
  const saved = new Map((clinic?.staffCuts ?? []).map((cut) => [cut.userId.toString(), cut]))
  return members
    .map((member) => {
      const cut = saved.get(member.userId.toString())
      return { userId: member.userId.toString(), name: names.get(member.userId.toString()) ?? '', role: member.role, amount: cut?.amount ?? 0, onlineAmount: cut?.onlineAmount ?? 0, ownerAmount: cut?.ownerAmount ?? null }
    })
    .sort((a, b) => b.amount - a.amount || b.onlineAmount - a.onlineAmount || a.name.localeCompare(b.name))
}

/** Saves each member's cut per session; members not listed keep none. */
export async function setStaffCuts(clinicId, cuts) {
  const members = await Membership.find({ clinicId, status: { $in: CUT_STATUSES }, userId: { $in: cuts.map((cut) => cut.userId) } }).select('userId')
  const allowed = new Set(members.map((item) => item.userId.toString()))
  if (cuts.some((cut) => !allowed.has(cut.userId))) {
    throw new ApiError(400, 'A staff cut can only go to an active member of this clinic')
  }
  const kept = cuts
    .map((cut) => ({ userId: cut.userId, amount: cut.amount, onlineAmount: cut.onlineAmount ?? 0, ownerAmount: cut.ownerAmount ?? null }))
    .filter((cut) => cut.amount > 0 || cut.onlineAmount > 0 || cut.ownerAmount > 0)
  await Clinic.updateOne({ _id: clinicId }, { $set: { staffCuts: kept } })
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

export async function setOnlineShare(clinicId, doctorId, share) {
  const doctor = await Doctor.findOne({ _id: doctorId, clinicId })
  if (!doctor) throw new ApiError(404, 'Doctor not found')
  doctor.onlineShare = share.type === 'same'
    ? { type: 'same', value: 0, valueUsd: 0 }
    : { type: share.type, value: share.value ?? 0, valueUsd: share.type === 'percent' ? 0 : share.valueUsd ?? 0 }
  await doctor.save()
  return { doctorId, onlineShare: doctor.onlineShare }
}

/** The trial pulses a laser session starts with, left out of the doctor's count: 10, 20 or 30. */
export function countedPulses(pulses) {
  if (!(pulses > 0)) return 0
  return Math.max(0, pulses - (pulses < 300 ? 10 : pulses <= 1000 ? 20 : 30))
}

/**
 * A clinician's share of one session of a service that sets its own: its percent of what is
 * left once the service's deduction comes off (a fixed amount or a part of the price).
 * A laser service ('per-pulse') pays as the clinics' sheet does: the pulses less the trial
 * ones, less those pulses x the deduction / the pulse price, times the percent. The sheet
 * writes the deduction and the pulse price in piasters (20 off a 75-piaster pulse); the pulse
 * price is kept in pounds (0.75), so it is turned into piasters here.
 */
export function serviceShareOf(share, value, pulses = 0, pricePerPulse = 0) {
  if (share.deductType === 'per-pulse') {
    const counted = countedPulses(pulses)
    if (!counted || !(pricePerPulse > 0)) return 0
    const piasters = pricePerPulse * 100
    return (Math.max(0, counted - (counted * share.deduct) / piasters) * share.percent) / 100
  }
  const deduct = share.deductType === 'percent' ? (value * share.deduct) / 100 : share.deduct
  return (Math.max(0, value - deduct) * share.percent) / 100
}

/** What a pulse cost this session: its charge over its pulses, else the service's pulse price. */
function pulsePriceOf(value, pulses, listPrice) {
  return pulses > 0 && value > 0 ? value / pulses : listPrice || 0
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
export async function earnings(clinicId, { from, to, mode = 'all', doctorId = null }, details = null) {
  const byMode = mode === 'online' ? { mode: 'online' } : mode === 'in-person' ? { mode: { $ne: 'online' } } : {}
  const onCollected = await paysOnCollected(clinicId)
  // Paid for ahead of a session not done yet: its share falls due once it is, shown meanwhile.
  const upcoming = onCollected
    ? await Appointment.find({
      clinicId,
      status: { $in: [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED, APPOINTMENT_STATUS.ARRIVED, APPOINTMENT_STATUS.IN_SESSION] },
      date: { $gte: from },
      ...byMode,
      ...(doctorId ? { doctorId } : {}),
    }).select('doctorId patientPackageId pulseDraws mode serviceId pulses date patientId')
    : []
  const upcomingIds = new Set(upcoming.map((item) => item._id.toString()))
  const [doctors, completed, cuts] = await Promise.all([
    Doctor.find({ clinicId, ...(doctorId ? { _id: doctorId } : {}) }).select('firstName lastName share onlineShare status userId email'),
    Appointment.find({ clinicId, status: APPOINTMENT_STATUS.COMPLETED, date: { $gte: from, $lte: to }, ...byMode, ...(doctorId ? { doctorId } : {}) }).select(
      'doctorId patientPackageId pulseDraws mode serviceId pulses date patientId',
    ),
    staffCuts(clinicId),
  ])
  const sessions = [...completed, ...upcoming]
  const paidCuts = cuts.filter((cut) => cut.amount > 0 || cut.onlineAmount > 0 || cut.ownerAmount > 0)
  // What one member takes from a session: from the owner's own sessions, their owner amount when set.
  // The owner's own sessions pay only what was set for them (none until set), and never to clinicians.
  const cutOf = (cut, online, ownerSession) => {
    if (ownerSession) return CLINICIAN_ROLES.has(cut.role) ? 0 : (cut.ownerAmount ?? 0)
    return online ? cut.onlineAmount : cut.amount
  }
  const cutFor = (online, ownerSession) => paidCuts.reduce((sum, cut) => sum + cutOf(cut, online, ownerSession), 0)
  // Charged sessions by kind: [in clinic, online] for other clinicians, then for the owner.
  const charged = { other: [0, 0], owner: [0, 0] }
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
  // A service with its own clinicians' share pays that on its sessions instead of the clinician's share.
  const serviceShares = new Map(
    (await Service.find({ clinicId, _id: { $in: [...new Set(sessions.map((item) => item.serviceId?.toString()).filter(Boolean))] }, 'doctorShare.percent': { $ne: null } }).select('doctorShare pricePerPulse')).map((item) => [
      item._id.toString(),
      { percent: item.doctorShare.percent, deduct: item.doctorShare.deduct, deductType: item.doctorShare.deductType, pricePerPulse: item.pricePerPulse },
    ]),
  )
  const collected = onCollected ? await collectedByInvoice(clinicId, [...invoices, ...packageInvoices].map((item) => item._id)) : new Map()
  const paidOf = (invoice, total) => Math.max(0, Math.min(total, collected.get(invoice._id.toString()) ?? 0))
  const invoiceBySession = new Map(invoices.map((item) => {
    const { total } = invoiceTotals(item)
    return [item.appointmentId.toString(), { total, paid: onCollected ? paidOf(item, total) : total, currency: item.currency ?? 'EGP' }]
  }))
  const packageInvoiceTotal = new Map(packageInvoices.map((item) => [item._id.toString(), invoiceTotals(item).total]))
  const packageInvoicePaid = new Map(packageInvoices.map((item) => {
    const { total } = invoiceTotals(item)
    return [item._id.toString(), onCollected ? paidOf(item, total) : total]
  }))
  const packagePrice = new Map(packages.map((item) => [item._id.toString(), item.price]))
  // What one session (or, for a pulse package, one pulse) of each package is worth.
  const perUnitOfEnrollment = new Map(
    enrollments.map((item) => {
      const total = item.invoiceId ? packageInvoiceTotal.get(item.invoiceId.toString()) : undefined
      const units = item.unit === 'pulses' ? item.pulsesTotal : item.sessionsTotal
      return [item._id.toString(), units > 0 ? (total ?? packagePrice.get(item.packageId.toString()) ?? 0) / units : 0]
    }),
  )
  // The same, of the money the package has collected so far (all of it when shares are paid on billing).
  const paidPerUnitOfEnrollment = new Map(
    enrollments.map((item) => {
      const units = item.unit === 'pulses' ? item.pulsesTotal : item.sessionsTotal
      const paid = item.invoiceId ? packageInvoicePaid.get(item.invoiceId.toString()) : undefined
      const perUnit = perUnitOfEnrollment.get(item._id.toString()) ?? 0
      return [item._id.toString(), paid === undefined || !onCollected ? perUnit : units > 0 ? paid / units : 0]
    }),
  )

  const rows = new Map(
    doctors.map((doctor) => [
      doctor._id.toString(),
      {
        doctorId: doctor._id.toString(),
        name: `${doctor.firstName} ${doctor.lastName}`.trim(),
        share: { type: doctor.share?.type ?? 'none', value: doctor.share?.value ?? 0 },
        onlineShare: { type: doctor.onlineShare?.type ?? 'same', value: doctor.onlineShare?.value ?? 0, valueUsd: doctor.onlineShare?.valueUsd ?? 0 },
        isOwner: owners.has(doctor._id.toString()),
        sessions: 0,
        onlineSessions: 0,
        unbilledSessions: 0,
        revenue: 0,
        earned: 0,
        staffCuts: 0,
        clinicNet: 0,
        // Sessions priced in dollars, kept apart from pounds.
        usd: { sessions: 0, onlineSessions: 0, revenue: 0, earned: 0, clinicNet: 0 },
        // Paying on collected money: what the sessions billed and would pay once fully paid,
        // sessions with nothing collected yet, and the share of sessions paid ahead of time.
        billed: 0,
        expectedEarned: 0,
        unpaidSessions: 0,
        dueLater: 0,
        dueLaterSessions: 0,
      },
    ]),
  )
  for (const session of sessions) {
    const row = rows.get(session.doctorId.toString())
    if (!row) continue
    const online = session.mode === 'online'
    let value = null
    let currency = 'EGP'
    // Pulses a package (paid in pounds) covered on a session whose extra pulses were billed in dollars.
    let poundsPart = 0
    // Of the value, what has been collected (the whole of it unless shares are paid on collected money).
    let paidValue = null
    if (session.patientPackageId) {
      value = perUnitOfEnrollment.get(session.patientPackageId.toString()) ?? null
      paidValue = paidPerUnitOfEnrollment.get(session.patientPackageId.toString()) ?? value
    } else {
      const draws = session.pulseDraws ?? []
      const fromPackages = draws.reduce((sum, draw) => sum + draw.pulses * (perUnitOfEnrollment.get(draw.enrollmentId.toString()) ?? 0), 0)
      const paidFromPackages = draws.reduce((sum, draw) => sum + draw.pulses * (paidPerUnitOfEnrollment.get(draw.enrollmentId.toString()) ?? 0), 0)
      const invoiced = invoiceBySession.get(session._id.toString())
      if (draws.length || invoiced !== undefined) {
        value = fromPackages + (invoiced?.total ?? 0)
        paidValue = paidFromPackages + (invoiced?.paid ?? 0)
      }
      if (invoiced?.currency === 'USD') {
        // Dollars are never added to pounds: the invoice is the dollar part, the package the pound part.
        currency = 'USD'
        value = invoiced.total
        poundsPart = fromPackages
      }
    }
    const later = upcomingIds.has(session._id.toString())
    if (!later) {
      row.sessions += 1
      if (online) row.onlineSessions += 1
    }
    if (value === null) {
      // Not charged yet: no pay and no staff cut until it is.
      if (!later) row.unbilledSessions += 1
      continue
    }
    // The part of the session's value collected so far.
    const paidRatio = onCollected && value > 0 ? Math.max(0, Math.min(1, (paidValue ?? 0) / value)) : 1
    const draws = session.pulseDraws ?? []
    const allPulses = session.pulses ?? draws.reduce((sum, draw) => sum + draw.pulses, 0)
    const packagePulses = draws.reduce((sum, draw) => sum + draw.pulses, 0)
    // An online session can have its own pay and its own staff cuts. The owner's own sessions
    // take no share: what is left after the staff's cuts is the owner's.
    const share = row.isOwner ? { type: 'none' } : online && row.onlineShare.type !== 'same' ? row.onlineShare : row.share
    const serviceShare = row.isOwner ? null : serviceShares.get(session.serviceId?.toString())
    // What the clinician takes from a value in pounds, by the service's own share when it has one.
    const poundShare = (amount, pulses, cut) => {
      if (serviceShare) return serviceShareOf(serviceShare, amount, pulses, pulsePriceOf(amount, pulses, serviceShare.pricePerPulse))
      if (share.type === 'percent') return (amount * share.value) / 100
      if (share.type === 'fixed') return share.value
      // The clinic keeps its fixed part; the clinician takes the rest after the staff's cuts.
      if (share.type === 'clinic-fixed') return Math.max(0, amount - share.value - cut)
      return 0
    }
    if (later) {
      // Paid for ahead: the share it will pay once the session is done, on what is collected.
      if (currency !== 'USD' && paidRatio > 0) {
        row.dueLater += poundShare(value, allPulses, 0) * paidRatio
        row.dueLaterSessions += 1
      }
      continue
    }
    const earnedBefore = { egp: row.earned, usd: row.usd.earned }
    // The staff's cuts come from sessions in pounds only; dollar sessions are settled by hand.
    // Paid on collected money, a session with nothing collected yet pays no one until it is.
    const unpaid = onCollected && currency !== 'USD' && paidRatio === 0
    const cut = currency === 'USD' || unpaid ? 0 : cutFor(online, row.isOwner)
    if (currency !== 'USD' && !unpaid) charged[row.isOwner ? 'owner' : 'other'][online ? 1 : 0] += 1
    row.staffCuts += cut
    if (currency === 'USD') {
      // The pulses a pound package covered stay in pounds, beside the dollar invoice, and are
      // paid as any pound session is.
      if (poundsPart > 0) {
        row.revenue += poundsPart
        // A fixed or clinic-fixed share is settled once: on the dollar invoice when the share has a
        // dollar amount (the pound part then goes to the clinician whole, or not at all for a fixed
        // share), else on the pound part, the dollar part being settled by hand.
        const settledInDollars = !serviceShare && share.valueUsd > 0 && ['fixed', 'clinic-fixed'].includes(share.type)
        if (!settledInDollars) row.earned += poundShare(poundsPart, packagePulses, 0)
        else if (share.type === 'clinic-fixed') row.earned += poundsPart
      }
      row.usd.sessions += 1
      if (online) row.usd.onlineSessions += 1
      row.usd.revenue += value
      // A service's own share is set in pounds: the dollar part is paid by the clinician's share.
      if (share.type === 'percent') row.usd.earned += (value * share.value) / 100
      // A fixed amount in pounds says nothing about dollars: without a dollar amount
      // (the in-clinic share has none; an online one left at 0) the session is settled
      // by hand, never paid in full or zeroed.
      const hasUsd = share.valueUsd > 0
      if (share.type === 'fixed' && hasUsd) row.usd.earned += share.valueUsd
      if (share.type === 'clinic-fixed' && hasUsd) row.usd.earned += Math.max(0, value - share.valueUsd)
    } else if (onCollected) {
      // The share of what the session would pay in full, paid on the part collected.
      const full = poundShare(value, allPulses, cut)
      row.billed += value
      row.expectedEarned += full
      if (unpaid) row.unpaidSessions += 1
      row.revenue += value * paidRatio
      row.earned += full * paidRatio
    } else {
      row.revenue += value
      row.earned += poundShare(value, allPulses, cut)
    }
    const line = (lineCurrency, lineValue, pulses, earned) => details?.push({
      appointmentId: session._id.toString(),
      doctorId: row.doctorId,
      date: session.date,
      patientId: session.patientId?.toString() ?? null,
      serviceId: session.serviceId?.toString() ?? null,
      pulses: pulses || null,
      currency: lineCurrency,
      value: round(lineValue),
      earned: round(earned),
      // How much of the value is collected (the whole of it unless shares are paid on collected money).
      paid: round(currency === 'EGP' && onCollected ? (paidValue ?? 0) : lineValue),
      // The share's terms, for the sheet: the percent and what comes off first.
      percent: serviceShare ? serviceShare.percent : share.type === 'percent' ? share.value : null,
      deduct: serviceShare ? serviceShare.deduct : null,
      deductType: serviceShare ? serviceShare.deductType : null,
    })
    if (currency === 'USD' && poundsPart > 0) {
      // One line per currency, so neither is added to the other.
      line('EGP', poundsPart, packagePulses, row.earned - earnedBefore.egp)
      line('USD', value, Math.max(0, allPulses - packagePulses), row.usd.earned - earnedBefore.usd)
    } else if (currency === 'USD') {
      line('USD', value, allPulses, row.usd.earned - earnedBefore.usd)
    } else {
      line('EGP', value, allPulses, row.earned - earnedBefore.egp)
    }
  }
  for (const row of rows.values()) {
    row.revenue = round(row.revenue)
    row.earned = round(row.earned)
    row.staffCuts = round(row.staffCuts)
    row.clinicNet = round(row.revenue - row.earned - row.staffCuts)
    row.usd.revenue = round(row.usd.revenue)
    row.usd.earned = round(row.usd.earned)
    row.usd.clinicNet = round(row.usd.revenue - row.usd.earned)
    row.billed = round(row.billed)
    row.expectedEarned = round(row.expectedEarned)
    row.dueLater = round(row.dueLater)
  }
  const list = [...rows.values()].filter((row) => row.sessions > 0 || row.dueLater > 0 || (mode === 'all' && (row.share.type !== 'none' || row.isOwner)))
  const staff = paidCuts
    .map((cut) => {
      let sessionsPaid = 0
      let earned = 0
      for (const [kind, ownerSession] of [['other', false], ['owner', true]]) {
        for (const [index, online] of [[0, false], [1, true]]) {
          const each = cutOf(cut, online, ownerSession)
          if (each > 0) sessionsPaid += charged[kind][index]
          earned += each * charged[kind][index]
        }
      }
      return { ...cut, sessions: sessionsPaid, earned: round(earned) }
    })
    .filter((cut) => mode === 'all' || cut.sessions > 0)
  const total = (field) => round(list.reduce((sum, row) => sum + row[field], 0))
  const totalUsd = (field) => round(list.reduce((sum, row) => sum + row.usd[field], 0))
  return {
    from,
    to,
    mode,
    clinicians: list.sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || b.clinicNet - a.clinicNet || a.name.localeCompare(b.name)),
    staff,
    totalRevenue: total('revenue'),
    totalEarned: total('earned'),
    totalStaff: round(staff.reduce((sum, row) => sum + row.earned, 0)),
    clinicNet: total('clinicNet'),
    usd: { totalRevenue: totalUsd('revenue'), totalEarned: totalUsd('earned'), clinicNet: totalUsd('clinicNet') },
    onCollected,
    totalExpectedEarned: total('expectedEarned'),
    totalDueLater: total('dueLater'),
  }
}

/** Money in, money out and what is left for each month of a year, counted the same way as profit(). */
/** The charged sessions behind each clinician's earnings, oldest first, with names to print. */
export async function earningSessions(clinicId, { from, to, doctorId = null }) {
  const details = []
  await earnings(clinicId, { from, to, doctorId }, details)
  const [patients, services] = await Promise.all([
    Patient.find({ clinicId, _id: { $in: [...new Set(details.map((item) => item.patientId).filter(Boolean))] } }).select('firstName lastName'),
    Service.find({ clinicId, _id: { $in: [...new Set(details.map((item) => item.serviceId).filter(Boolean))] } }).select('name pricePerPulse'),
  ])
  const patientName = new Map(patients.map((item) => [item._id.toString(), `${item.firstName} ${item.lastName}`.trim()]))
  const serviceOf = new Map(services.map((item) => [item._id.toString(), item]))
  return details
    .map((item) => {
      const service = item.serviceId ? serviceOf.get(item.serviceId) : null
      return {
        ...item,
        patientName: patientName.get(item.patientId) ?? '',
        serviceName: service?.name ?? '',
        pricePerPulse: item.pulses ? round(pulsePriceOf(item.value, item.pulses, service?.pricePerPulse)) || null : null,
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

export async function yearly(clinicId, year) {
  const range = { $gte: `${year}-01-01`, $lte: `${year}-12-31` }
  const month = { $substrBytes: ['$paidOn', 0, 7] }
  const [payments, expenses] = await Promise.all([
    Payment.aggregate([
      { $match: { clinicId, paidOn: range, currency: { $ne: 'USD' } } },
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

/**
 * The dollar accounts for a period, kept apart from pounds: every dollar invoice issued in it
 * (patient, clinician, session, what was paid and what is still due) and every dollar payment made in it.
 */
export async function usdLedger(clinicId, { from, to }) {
  const [invoices, payments] = await Promise.all([
    Invoice.find({ clinicId, currency: 'USD', issuedOn: { $gte: from, $lte: to }, status: { $ne: INVOICE_STATUS.VOID } }).sort({ issuedOn: -1, createdAt: -1 }),
    Payment.find({ clinicId, currency: 'USD', paidOn: { $gte: from, $lte: to } }).sort({ paidOn: -1, createdAt: -1 }),
  ])
  const paymentInvoices = await Invoice.find({ clinicId, _id: { $in: payments.map((item) => item.invoiceId) } }).select('number patientId')
  const allInvoices = new Map([...invoices, ...paymentInvoices].map((item) => [item._id.toString(), item]))
  const [allPaid, appointments, patients] = await Promise.all([
    Payment.find({ clinicId, invoiceId: { $in: invoices.map((item) => item._id) } }).select('invoiceId amount kind'),
    Appointment.find({ clinicId, _id: { $in: invoices.map((item) => item.appointmentId).filter(Boolean) } }).select('doctorId date mode'),
    Patient.find({ clinicId, _id: { $in: [...allInvoices.values()].map((item) => item.patientId) } }).select('firstName lastName'),
  ])
  const doctors = await Doctor.find({ clinicId, _id: { $in: appointments.map((item) => item.doctorId) } }).select('firstName lastName')
  const nameOf = (person) => (person ? `${person.firstName} ${person.lastName}`.trim() : '')
  const patientName = new Map(patients.map((item) => [item._id.toString(), nameOf(item)]))
  const doctorName = new Map(doctors.map((item) => [item._id.toString(), nameOf(item)]))
  const appointmentOf = new Map(appointments.map((item) => [item._id.toString(), item]))
  const paidOn = new Map()
  for (const payment of allPaid) {
    const key = payment.invoiceId.toString()
    paidOn.set(key, (paidOn.get(key) ?? 0) + (payment.kind === 'refund' ? -payment.amount : payment.amount))
  }

  const invoiceRows = invoices.map((invoice) => {
    const total = invoiceTotals(invoice).total
    const paid = round(paidOn.get(invoice._id.toString()) ?? 0)
    const appointment = invoice.appointmentId ? appointmentOf.get(invoice.appointmentId.toString()) : null
    return {
      invoiceId: invoice._id.toString(),
      number: invoice.number,
      issuedOn: invoice.issuedOn,
      patientId: invoice.patientId.toString(),
      patientName: patientName.get(invoice.patientId.toString()) ?? '',
      doctorName: appointment ? (doctorName.get(appointment.doctorId.toString()) ?? '') : '',
      sessionDate: appointment?.date ?? '',
      mode: appointment?.mode ?? null,
      description: invoice.items.map((item) => item.description).join(' · '),
      total: round(total),
      paid,
      due: round(Math.max(0, total - paid)),
    }
  })
  const paymentRows = payments.map((payment) => {
    const invoice = allInvoices.get(payment.invoiceId.toString())
    return {
      id: payment._id.toString(),
      paidOn: payment.paidOn,
      invoiceId: payment.invoiceId.toString(),
      number: invoice?.number ?? '',
      patientName: invoice ? (patientName.get(invoice.patientId.toString()) ?? '') : '',
      method: payment.method,
      kind: payment.kind ?? 'payment',
      amount: round(payment.kind === 'refund' ? -payment.amount : payment.amount),
    }
  })
  const byMethod = {}
  for (const row of paymentRows) byMethod[row.method] = round((byMethod[row.method] ?? 0) + row.amount)
  const sum = (rows, field) => round(rows.reduce((total, row) => total + row[field], 0))
  return {
    from,
    to,
    totals: {
      invoices: invoiceRows.length,
      invoiced: sum(invoiceRows, 'total'),
      collected: sum(paymentRows, 'amount'),
      due: sum(invoiceRows, 'due'),
    },
    byMethod,
    invoices: invoiceRows,
    payments: paymentRows,
  }
}
