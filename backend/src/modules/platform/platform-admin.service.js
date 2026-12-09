import mongoose from 'mongoose'
import { CLINIC_ROLE, CLINIC_STATUS, MEMBERSHIP_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { hashPassword } from '../../utils/password.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Clinic, SUBSCRIPTION_STATUS } from '../clinics/clinic.model.js'
import { Invoice } from '../invoices/invoice.model.js'
import { Membership } from '../memberships/membership.model.js'
import { Patient } from '../patients/patient.model.js'
import { User } from '../users/user.model.js'
import { ClinicLogo } from './clinic-logo.model.js'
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

/** Usage numbers, notes and payments for one clinic's page. */
export async function clinicExtras(clinicId) {
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1))
  const [clinic, staff, appointmentsThisMonth, invoicesThisMonth, activity] = await Promise.all([
    Clinic.findById(clinicId).select('+adminNotes +subscriptionPayments'),
    Membership.countDocuments({ clinicId, status: MEMBERSHIP_STATUS.ACTIVE }),
    Appointment.countDocuments({ clinicId, createdAt: { $gte: monthStart } }),
    Invoice.countDocuments({ clinicId, createdAt: { $gte: monthStart } }),
    activityByClinic([new mongoose.Types.ObjectId(String(clinicId))]),
  ])
  return {
    adminNotes: clinic?.adminNotes ?? '',
    payments: [...(clinic?.subscriptionPayments ?? [])]
      .sort((a, b) => b.paidAt - a.paidAt)
      .map((item) => ({
        id: item._id.toString(),
        amount: item.amount,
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

/** Records a paid cycle: the end date moves one month or year on from today or from the current end, whichever is later. */
export async function renewClinic(actor, clinicId, input) {
  const clinic = await findClinic(clinicId, '+subscriptionPayments')
  const now = new Date()
  const current = clinic.subscriptionEndsAt && clinic.subscriptionEndsAt > now ? clinic.subscriptionEndsAt : now
  const periodEndsAt = addCycle(current, clinic.plan)
  const amount = input.amount ?? clinic.annualFee
  clinic.subscriptionPayments.push({
    amount,
    paidAt: input.paidAt ? new Date(`${input.paidAt}T12:00:00.000Z`) : now,
    periodEndsAt,
    note: input.note ?? '',
    recordedBy: actor.fullName || actor.email || '',
  })
  clinic.subscriptionEndsAt = periodEndsAt
  clinic.subscriptionStatus = SUBSCRIPTION_STATUS.ACTIVE
  if (clinic.status === CLINIC_STATUS.TRIAL) {
    clinic.status = CLINIC_STATUS.ACTIVE
  }
  await clinic.save()
  await logPlatform(actor, 'clinic.renew', clinic, `${amount} → ${periodEndsAt.toISOString().slice(0, 10)}`)
  return { subscriptionEndsAt: periodEndsAt }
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
  await user.save()
  await logPlatform(actor, 'owner.password', clinic, user.email)
  return { email: user.email }
}

const LOGO_TYPES = {
  'image/png': (data) => data.subarray(0, 4).toString('hex') === '89504e47',
  'image/jpeg': (data) => data[0] === 0xff && data[1] === 0xd8,
  'image/webp': (data) => data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP',
}
export const LOGO_MAX_BYTES = 300 * 1024

/** Stores an uploaded logo and points the clinic's logo at its public address. */
export async function saveClinicLogo(actor, clinicId, dataUrl, publicBase) {
  const clinic = await findClinic(clinicId)
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  const data = match ? Buffer.from(match[2], 'base64') : null
  if (!match || !data.length || !LOGO_TYPES[match[1]](data)) {
    throw new ApiError(400, 'Send a PNG, JPEG or WebP image')
  }
  if (data.length > LOGO_MAX_BYTES) {
    throw new ApiError(413, 'The logo is too large')
  }
  await ClinicLogo.findOneAndUpdate(
    { clinicId: clinic._id },
    { contentType: match[1], data },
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
