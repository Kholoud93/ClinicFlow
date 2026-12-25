import mongoose from 'mongoose'
import { CLINIC_ROLE, CLINIC_STATUS, MEMBERSHIP_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { hashPassword } from '../../utils/password.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Clinic, SUBSCRIPTION_STATUS } from '../clinics/clinic.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Invoice } from '../invoices/invoice.model.js'
import { Membership } from '../memberships/membership.model.js'
import { Patient } from '../patients/patient.model.js'
import { PushSubscription } from '../push/push.model.js'
import { User } from '../users/user.model.js'
import { ClinicLogo } from './clinic-logo.model.js'
import { parseImageDataUrl } from '../../utils/image-upload.js'
import { PlatformLog } from './platform-log.model.js'

const DAY = 24 * 60 * 60 * 1000
/** A clinic that booked nothing for this long counts as dormant. */
export const DORMANT_DAYS = 14
/** Subscriptions ending within this many days are due for renewal. */
export const RENEWAL_WINDOW_DAYS = 30

/** Records what a platform admin did. Never fails the action itself. */
export async function logPlatform(actor, action, clinic, detail = '') {
  try {
    await PlatformLog.create({
      actorId: actor._id,
      actorName: actor.fullName || actor.email || '',
      action,
      clinicId: clinic?._id ?? null,
      clinicName: clinic?.name ?? '',
      detail: String(detail).slice(0, 500),
    })
  } catch (error) {
    console.error('Platform log failed', error)
  }
}

export async function listPlatformLogs({ skip, limit, clinicId }) {
  const filter = clinicId ? { clinicId } : {}
  const [items, total] = await Promise.all([
    PlatformLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    PlatformLog.countDocuments(filter),
  ])
  return { items: items.map((item) => item.toSafeObject()), total }
}

async function findClinic(clinicId, select = '') {
  const clinic = await Clinic.findById(clinicId).select(select)
  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }
  return clinic
}

/** When each clinic last booked an appointment, and how many it booked in the last 30 days. */
export async function activityByClinic(clinicIds) {
  if (clinicIds.length === 0) return new Map()
  const since = new Date(Date.now() - 30 * DAY)
  const rows = await Appointment.aggregate([
    { $match: { clinicId: { $in: clinicIds } } },
    {
      $group: {
        _id: '$clinicId',
        lastActivityAt: { $max: '$createdAt' },
        recentAppointments: { $sum: { $cond: [{ $gte: ['$createdAt', since] }, 1, 0] } },
      },
    },
  ])
  return new Map(rows.map((row) => [row._id.toString(), row]))
}

export async function patientCountsByClinic(clinicIds) {
  if (clinicIds.length === 0) return new Map()
  const rows = await Patient.aggregate([
    { $match: { clinicId: { $in: clinicIds } } },
    { $group: { _id: '$clinicId', count: { $sum: 1 } } },
  ])
  return new Map(rows.map((row) => [row._id.toString(), row.count]))
}

/** Extra list filters: subscriptions about to end, or clinics that stopped booking. */
export async function dueFilter(due) {
  const now = Date.now()
  if (due === 'expiring') {
    return {
      subscriptionStatus: { $ne: SUBSCRIPTION_STATUS.CANCELLED },
      subscriptionEndsAt: { $ne: null, $lte: new Date(now + RENEWAL_WINDOW_DAYS * DAY) },
    }
  }
  if (due === 'dormant') {
    const recent = await Appointment.distinct('clinicId', { createdAt: { $gte: new Date(now - DORMANT_DAYS * DAY) } })
    return {
      _id: { $nin: recent },
      isPublicDemo: { $ne: true },
      status: { $in: [CLINIC_STATUS.ACTIVE, CLINIC_STATUS.TRIAL] },
      createdAt: { $lt: new Date(now - DORMANT_DAYS * DAY) },
    }
  }
  return {}
}

/** The overview's to-do lists: renewals coming up, dormant clinics, new sign-ups and income by month. */
export async function overviewExtras() {
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1))

  const [renewals, dormantClinics, newThisMonth, income] = await Promise.all([
    Clinic.find({ isPublicDemo: { $ne: true }, status: { $ne: CLINIC_STATUS.SUSPENDED }, ...(await dueFilter('expiring')) })
      .sort({ subscriptionEndsAt: 1 })
      .limit(20),
    Clinic.find(await dueFilter('dormant')).sort({ createdAt: 1 }).limit(20),
    Clinic.countDocuments({ isPublicDemo: { $ne: true }, createdAt: { $gte: monthStart } }),
    Clinic.aggregate([
      { $unwind: '$subscriptionPayments' },
      { $match: { 'subscriptionPayments.paidAt': { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$subscriptionPayments.paidAt' } },
          total: { $sum: '$subscriptionPayments.amount' },
        },
      },
    ]),
  ])

  const activity = await activityByClinic(dormantClinics.map((item) => item._id))
  const totals = new Map(income.map((row) => [row._id, row.total]))
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1))
    const key = date.toISOString().slice(0, 7)
    return { month: key, total: totals.get(key) || 0 }
  })

  return {
    newThisMonth,
    renewals: renewals.map((clinic) => ({
      id: clinic._id.toString(),
      name: clinic.name,
      plan: clinic.plan,
      annualFee: clinic.annualFee,
      subscriptionStatus: clinic.subscriptionStatus,
      subscriptionEndsAt: clinic.subscriptionEndsAt,
    })),
    dormant: dormantClinics.map((clinic) => ({
      id: clinic._id.toString(),
      name: clinic.name,
      city: clinic.city,
      lastActivityAt: activity.get(clinic._id.toString())?.lastActivityAt ?? null,
    })),
    income: months,
  }
}

const money = (value) => Math.round(value * 100) / 100
const renewalsOf = (entries) => entries.filter((entry) => entry.kind !== 'collection')
/** What a ledger entry charged: nothing for a collection; older renewals were paid in full. */
const dueOf = (entry) => (entry.kind === 'collection' ? 0 : entry.amountDue ?? entry.amount)

/** What the next billing cycle costs this clinic after the discount agreed with it. */
export function cyclePrice(clinic, renewalsSoFar) {
  const fee = clinic.annualFee ?? 0
  const discount = clinic.subscriptionDiscount ?? {}
  const first = renewalsSoFar === 0
  if (discount.mode === 'every-percent' || (discount.mode === 'first-percent' && first)) {
    return money(fee * (1 - (discount.percent ?? 0) / 100))
  }
  if (discount.mode === 'first-price' && first) return money(discount.firstPrice ?? 0)
  return fee
}

/** Charged, received and still owed over a clinic's whole ledger, plus any charge not written in it. */
export function ledgerTotals(entries = [], opening = 0) {
  const due = opening + entries.reduce((total, entry) => total + dueOf(entry), 0)
  const paid = entries.reduce((total, entry) => total + entry.amount, 0)
  return { due: money(due), paid: money(paid), outstanding: money(Math.max(due - paid, 0)), credit: money(Math.max(paid - due, 0)) }
}

/**
 * A paying clinic with no renewal on its ledger still owes its current period: the
 * first cycle's price. The first renewal recorded is that payment and replaces it.
 */
function openingCharge(clinic, entries) {
  if (!clinic || clinic.isPublicDemo || renewalsOf(entries).length > 0) return 0
  if (![SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.PAST_DUE].includes(clinic.subscriptionStatus)) return 0
  return cyclePrice(clinic, 0)
}

/** The ledger totals for one clinic, counting the current period it was never billed for. */
export function clinicBalance(clinic, entries = clinic?.subscriptionPayments ?? []) {
  return ledgerTotals(entries, openingCharge(clinic, entries))
}

function discountOf(clinic) {
  const discount = clinic?.subscriptionDiscount ?? {}
  return { mode: discount.mode || 'none', percent: discount.percent ?? 0, firstPrice: discount.firstPrice ?? 0 }
}

/** Usage numbers, notes, pricing and the payment ledger for one clinic's page. */
export async function clinicExtras(clinicId) {
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1))
  const [clinic, staff, appointmentsThisMonth, invoicesThisMonth, activity] = await Promise.all([
    Clinic.findById(clinicId).select('+adminNotes +subscriptionPayments +subscriptionDiscount'),
    Membership.countDocuments({ clinicId, status: MEMBERSHIP_STATUS.ACTIVE }),
    Appointment.countDocuments({ clinicId, createdAt: { $gte: monthStart } }),
    Invoice.countDocuments({ clinicId, createdAt: { $gte: monthStart } }),
    activityByClinic([new mongoose.Types.ObjectId(String(clinicId))]),
  ])
  const entries = clinic?.subscriptionPayments ?? []
  return {
    adminNotes: clinic?.adminNotes ?? '',
    discount: discountOf(clinic),
    balance: clinicBalance(clinic, entries),
    nextPrice: clinic ? cyclePrice(clinic, renewalsOf(entries).length) : 0,
    payments: [...entries]
      .sort((a, b) => b.paidAt - a.paidAt || b.createdAt - a.createdAt)
      .map((item) => ({
        id: item._id.toString(),
        kind: item.kind || 'renewal',
        amountDue: dueOf(item),
        amount: item.amount,
        method: item.method || '',
        paidAt: item.paidAt,
        periodEndsAt: item.periodEndsAt,
        note: item.note,
        recordedBy: item.recordedBy,
      })),
    usage: {
      staff,
      appointmentsThisMonth,
      invoicesThisMonth,
      lastActivityAt: activity.get(String(clinicId))?.lastActivityAt ?? null,
    },
  }
}

function addCycle(from, plan) {
  const next = new Date(from)
  if (plan === 'monthly') {
    next.setUTCMonth(next.getUTCMonth() + 1)
  } else {
    next.setUTCFullYear(next.getUTCFullYear() + 1)
  }
  return next
}

const toDay = (value) => new Date(`${value}T12:00:00.000Z`)
const actorName = (actor) => actor.fullName || actor.email || ''

/**
 * Adds a billing cycle: the end date moves one month or year on from today or from
 * the current end, whichever is later. The cycle costs the clinic's discounted price
 * unless another is given; what was paid now may be less (the rest is collected later).
 */
export async function renewClinic(actor, clinicId, input) {
  const clinic = await findClinic(clinicId, '+subscriptionPayments +subscriptionDiscount')
  const now = new Date()
  const current = clinic.subscriptionEndsAt && clinic.subscriptionEndsAt > now ? clinic.subscriptionEndsAt : now
  const periodEndsAt = addCycle(current, clinic.plan)
  const amountDue = input.amountDue ?? cyclePrice(clinic, renewalsOf(clinic.subscriptionPayments).length)
  const amount = input.amount ?? amountDue
  clinic.subscriptionPayments.push({
    kind: 'renewal',
    amountDue,
    amount,
    method: input.method ?? '',
    paidAt: input.paidAt ? toDay(input.paidAt) : now,
    periodEndsAt,
    previousEndsAt: clinic.subscriptionEndsAt ?? null,
    note: input.note ?? '',
    recordedBy: actorName(actor),
  })
  clinic.subscriptionEndsAt = periodEndsAt
  clinic.subscriptionStatus = SUBSCRIPTION_STATUS.ACTIVE
  if (clinic.status === CLINIC_STATUS.TRIAL) {
    clinic.status = CLINIC_STATUS.ACTIVE
  }
  await clinic.save()
  await logPlatform(actor, 'clinic.renew', clinic, `${amount}/${amountDue} → ${periodEndsAt.toISOString().slice(0, 10)}`)
  return { subscriptionEndsAt: periodEndsAt }
}

/** Records money received from a clinic towards what it owes. */
export async function collectPayment(actor, clinicId, input) {
  const clinic = await findClinic(clinicId, '+subscriptionPayments +subscriptionDiscount')
  clinic.subscriptionPayments.push({
    kind: 'collection',
    amountDue: 0,
    amount: input.amount,
    method: input.method ?? '',
    paidAt: input.paidAt ? toDay(input.paidAt) : new Date(),
    note: input.note ?? '',
    recordedBy: actorName(actor),
  })
  await clinic.save()
  await logPlatform(actor, 'clinic.collect', clinic, String(input.amount))
  return clinicBalance(clinic)
}

function findEntry(clinic, paymentId) {
  const entry = clinic.subscriptionPayments.id(paymentId)
  if (!entry) throw new ApiError(404, 'Payment not found')
  const renewals = renewalsOf(clinic.subscriptionPayments)
  const latest = renewals.reduce((last, item) => (!last || item.createdAt >= last.createdAt ? item : last), null)
  return { entry, renewals, isLatestRenewal: entry.kind !== 'collection' && latest?._id.equals(entry._id) }
}

/** Corrects a ledger entry. Changing the latest renewal's end date moves the subscription's end too. */
export async function updatePayment(actor, clinicId, paymentId, input) {
  const clinic = await findClinic(clinicId, '+subscriptionPayments +subscriptionDiscount')
  const { entry, isLatestRenewal } = findEntry(clinic, paymentId)
  if (input.amount !== undefined) entry.amount = input.amount
  if (input.paidAt !== undefined) entry.paidAt = toDay(input.paidAt)
  if (input.note !== undefined) entry.note = input.note
  if (input.method !== undefined) entry.method = input.method
  if (entry.kind !== 'collection') {
    if (input.amountDue !== undefined) entry.amountDue = input.amountDue
    if (entry.amountDue == null) entry.amountDue = entry.amount
    if (input.periodEndsAt !== undefined) {
      entry.periodEndsAt = toDay(input.periodEndsAt)
      if (isLatestRenewal) clinic.subscriptionEndsAt = entry.periodEndsAt
    }
  }
  await clinic.save()
  await logPlatform(actor, 'clinic.payment', clinic, `edit ${entry.amount}/${dueOf(entry)}`)
  return clinicBalance(clinic)
}

/** Removes a ledger entry recorded by mistake. Removing the latest renewal puts the old end date back. */
export async function removePayment(actor, clinicId, paymentId) {
  const clinic = await findClinic(clinicId, '+subscriptionPayments +subscriptionDiscount')
  const { entry, renewals, isLatestRenewal } = findEntry(clinic, paymentId)
  if (isLatestRenewal) {
    const earlier = renewals.filter((item) => !item._id.equals(entry._id)).sort((a, b) => b.createdAt - a.createdAt)[0]
    // Older renewals did not keep the end date before them; fall back to the previous renewal's.
    if (entry.previousEndsAt !== undefined) clinic.subscriptionEndsAt = entry.previousEndsAt
    else if (earlier?.periodEndsAt) clinic.subscriptionEndsAt = earlier.periodEndsAt
  }
  const detail = `delete ${entry.kind || 'renewal'} ${entry.amount}`
  entry.deleteOne()
  await clinic.save()
  await logPlatform(actor, 'clinic.payment', clinic, detail)
  return clinicBalance(clinic)
}

/** Every clinic's account: what it was charged, what came in and what is still owed. */
export async function collectionsOverview() {
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1))
  const clinics = await Clinic.find({ isPublicDemo: { $ne: true } })
    .select('name plan annualFee subscriptionStatus subscriptionEndsAt status +subscriptionPayments +subscriptionDiscount')
  const received = (from) => clinics.reduce((total, clinic) => total + clinic.subscriptionPayments
    .filter((entry) => entry.paidAt >= from)
    .reduce((sum, entry) => sum + entry.amount, 0), 0)
  const rows = clinics.map((clinic) => {
    const entries = clinic.subscriptionPayments
    const last = entries.reduce((latest, entry) => (entry.amount > 0 && (!latest || entry.paidAt > latest) ? entry.paidAt : latest), null)
    return {
      id: clinic._id.toString(),
      name: clinic.name,
      plan: clinic.plan,
      status: clinic.status,
      subscriptionStatus: clinic.subscriptionStatus,
      subscriptionEndsAt: clinic.subscriptionEndsAt,
      discount: discountOf(clinic),
      nextPrice: cyclePrice(clinic, renewalsOf(entries).length),
      lastPaidAt: last,
      ...clinicBalance(clinic, entries),
    }
  }).sort((a, b) => b.outstanding - a.outstanding || a.name.localeCompare(b.name))
  return {
    totals: {
      receivedThisMonth: money(received(monthStart)),
      receivedThisYear: money(received(yearStart)),
      received: money(rows.reduce((total, row) => total + row.paid, 0)),
      outstanding: money(rows.reduce((total, row) => total + row.outstanding, 0)),
      owing: rows.filter((row) => row.outstanding > 0).length,
    },
    clinics: rows,
  }
}

export async function saveAdminNotes(actor, clinicId, notes) {
  const clinic = await findClinic(clinicId, '+adminNotes')
  clinic.adminNotes = notes
  await clinic.save()
  await logPlatform(actor, 'clinic.notes', clinic)
  return { adminNotes: clinic.adminNotes }
}

/** Sets a new password on the clinic owner's account and signs them out everywhere. */
export async function resetOwnerPassword(actor, clinicId, password) {
  const clinic = await findClinic(clinicId)
  if (clinic.isPublicDemo) {
    throw new ApiError(409, 'The public demo sign-ins cannot be changed')
  }
  const membership = await Membership.findOne({ clinicId, role: CLINIC_ROLE.OWNER, status: MEMBERSHIP_STATUS.ACTIVE })
  const user = membership && await User.findById(membership.userId)
  if (!user) {
    throw new ApiError(404, 'This clinic has no owner account')
  }
  if (user.isPlatformAdmin) {
    throw new ApiError(403, 'A platform admin password cannot be reset from here')
  }
  user.passwordHash = await hashPassword(password)
  user.passwordChangedAt = new Date()
  user.endAllSessions()
  await user.save()
  await PushSubscription.deleteMany({ userId: user._id })
  await logPlatform(actor, 'owner.password', clinic, user.email)
  return { email: user.email }
}

/**
 * Changes the email the clinic owner signs in with. Their clinician profiles under the old
 * email follow, so the owner's own sessions (dollar ones too) stay theirs.
 */
export async function changeOwnerEmail(actor, clinicId, email) {
  const clinic = await findClinic(clinicId)
  if (clinic.isPublicDemo) {
    throw new ApiError(409, 'The public demo sign-ins cannot be changed')
  }
  const membership = await Membership.findOne({ clinicId, role: CLINIC_ROLE.OWNER, status: MEMBERSHIP_STATUS.ACTIVE })
  const user = membership && await User.findById(membership.userId)
  if (!user) {
    throw new ApiError(404, 'This clinic has no owner account')
  }
  if (user.isPlatformAdmin) {
    throw new ApiError(403, 'A platform admin email cannot be changed from here')
  }
  const next = email.trim().toLowerCase()
  const previous = user.email
  if (next === previous) return { email: previous }
  if (await User.exists({ email: next, _id: { $ne: user._id } })) {
    throw new ApiError(409, 'Another account already uses this email', [{ path: 'email', message: 'Another account already uses this email' }])
  }
  user.email = next
  await user.save()
  const clinicIds = (await Membership.find({ userId: user._id }).select('clinicId')).map((item) => item.clinicId)
  await Doctor.updateMany({ clinicId: { $in: clinicIds }, email: previous }, { $set: { email: next } })
  await logPlatform(actor, 'owner.email', clinic, `${previous} → ${next}`)
  return { email: next }
}

export const LOGO_MAX_BYTES = 300 * 1024

/** Stores an uploaded logo and points the clinic's logo at its public address. */
export async function saveClinicLogo(actor, clinicId, dataUrl, publicBase) {
  const clinic = await findClinic(clinicId)
  const { contentType, data } = parseImageDataUrl(dataUrl, LOGO_MAX_BYTES, 'The logo is too large')
  await ClinicLogo.findOneAndUpdate(
    { clinicId: clinic._id },
    { contentType, data },
    { upsert: true },
  )
  clinic.logo = `${publicBase}/public/logos/${clinic._id}?v=${Date.now()}`
  await clinic.save()
  await logPlatform(actor, 'clinic.logo', clinic)
  return { logo: clinic.logo }
}

export async function removeClinicLogo(actor, clinicId) {
  const clinic = await findClinic(clinicId)
  await ClinicLogo.deleteOne({ clinicId: clinic._id })
  clinic.logo = ''
  await clinic.save()
  await logPlatform(actor, 'clinic.logo', clinic, 'removed')
  return { logo: '' }
}

export async function readClinicLogo(clinicId) {
  const logo = await ClinicLogo.findOne({ clinicId })
  if (!logo) {
    throw new ApiError(404, 'No logo')
  }
  return logo
}
