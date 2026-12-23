import mongoose from 'mongoose'
import {
  ACCOUNT_STATUS,
  CLINIC_ROLE,
  CLINIC_STATUS,
  MEMBERSHIP_STATUS,
} from '../../constants/roles.js'
import { PLAN_PRICES } from '../../constants/plans.js'
import { ApiError } from '../../utils/api-error.js'
import { escapeRegExp } from '../../utils/regexp.js'
import { assertSpecialtiesForType } from '../clinics/clinic-type.js'
import { defaultWorkingHours } from '../../utils/hours.js'
import { hashPassword } from '../../utils/password.js'
import { Clinic, SUBSCRIPTION_STATUS } from '../clinics/clinic.model.js'
import { Membership } from '../memberships/membership.model.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Patient } from '../patients/patient.model.js'
import { Doctor, doctorSpecialtyFilter } from '../doctors/doctor.model.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'
import { User } from '../users/user.model.js'
import { ClinicLogo } from './clinic-logo.model.js'
import { demoVisitStats } from '../demo/public-demo.js'
import {
  activityByClinic,
  clinicExtras,
  dueFilter,
  logPlatform,
  overviewExtras,
  patientCountsByClinic,
} from './platform-admin.service.js'

function normalizeSpecialties(specialties) {
  const seen = new Set()
  return specialties
    .map((item) => ({
      name: item.name.trim(),
      department: item.department,
      description: (item.description || '').trim(),
    }))
    .filter((item) => {
      const key = item.name.toLowerCase()
      if (seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })
}

function parseOptionalDate(value) {
  if (value === undefined || value === null || value === '') {
    return null
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`)
  }
  return new Date(value)
}

async function runInTransaction(work) {
  const session = await mongoose.startSession()
  try {
    session.startTransaction()
    const result = await work(session)
    await session.commitTransaction()
    return result
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction()
    }
    const message = String(error.message || '')
    if (
      error.codeName === 'IllegalOperation'
      || message.includes('Transaction numbers are only allowed')
      || message.includes('replica set')
    ) {
      return work(null)
    }
    throw error
  } finally {
    session.endSession()
  }
}

async function resolveOwner(ownerInput, session) {
  if (ownerInput.existingUserId) {
    const user = await User.findById(ownerInput.existingUserId).session(session)
    if (!user) {
      throw new ApiError(404, 'Owner user not found')
    }
    if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
      throw new ApiError(400, 'Owner account is disabled')
    }
    return { user, created: false }
  }

  const email = ownerInput.email.toLowerCase().trim()
  const existing = await User.findOne({ email }).session(session)

  if (existing) {
    if (!ownerInput.reuseExisting) {
      throw new ApiError(409, 'Owner email is already registered', [
        { path: 'owner.email', message: 'Email already exists. Enable reuse or choose another email.' },
      ])
    }
    if (existing.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
      throw new ApiError(400, 'Owner account is disabled')
    }
    return { user: existing, created: false }
  }

  const [user] = await User.create([{
    fullName: ownerInput.fullName,
    email,
    phone: ownerInput.phone,
    passwordHash: await hashPassword(ownerInput.password),
    accountStatus: ACCOUNT_STATUS.ACTIVE,
    isPlatformAdmin: false,
  }], session ? { session } : undefined)

  return { user, created: true }
}

export async function createSpecialties(clinicId, specialties, session) {
  const docs = normalizeSpecialties(specialties).map((item) => ({
    clinicId,
    department: item.department,
    name: item.name,
    description: item.description,
    active: true,
  }))
  if (docs.length === 0) {
    return []
  }
  // Inside a transaction Mongoose saves several documents only one after another (ordered).
  const created = await Specialty.create(docs, session ? { session, ordered: true } : undefined)
  return created.map((item) => item.toSafeObject())
}

async function syncSpecialties(clinicId, specialties, session) {
  const desired = normalizeSpecialties(specialties)
  const existing = await Specialty.find({ clinicId }).session(session)
  const existingByName = new Map(existing.map((item) => [item.name.toLowerCase(), item]))
  const keptIds = new Set()
  const result = []

  for (const item of desired) {
    const current = existingByName.get(item.name.toLowerCase())
    if (current) {
      if (current.department !== item.department) {
        const inUse = await Doctor.exists({ clinicId, ...doctorSpecialtyFilter(current._id) }).session(session)
          || await Service.exists({ clinicId, specialtyId: current._id }).session(session)
        if (inUse) {
          throw new ApiError(409, `Specialty "${current.name}" is in use and cannot change department`)
        }
        current.department = item.department
      }
      current.description = item.description
      current.active = true
      current.deletedAt = null
      await current.save(session ? { session } : undefined)
      keptIds.add(current._id.toString())
      result.push(current.toSafeObject())
    } else {
      const [created] = await Specialty.create([{
        clinicId,
        department: item.department,
        name: item.name,
        description: item.description,
        active: true,
      }], session ? { session } : undefined)
      keptIds.add(created._id.toString())
      result.push(created.toSafeObject())
    }
  }

  for (const item of existing) {
    if (!keptIds.has(item._id.toString())) {
      item.active = false
      await item.save(session ? { session } : undefined)
    }
  }

  return result
}

function clinicPayloadFromInput(input) {
  return {
    name: input.name,
    slug: input.slug?.toLowerCase().trim(),
    description: input.description || '',
    logo: input.logo || '',
    phone: input.phone,
    email: input.email.toLowerCase(),
    website: input.website || '',
    address: input.address,
    area: input.area || '',
    buildingNumber: input.buildingNumber || '',
    mapsUrl: input.mapsUrl || '',
    city: input.city,
    country: 'Egypt',
    timezone: input.timezone || 'Africa/Cairo',
    type: input.type || 'general',
    structure: input.structure || 'clinic',
    status: input.status || CLINIC_STATUS.ACTIVE,
    plan: input.plan || 'yearly',
    annualFee: input.annualFee ?? PLAN_PRICES[input.plan || 'yearly'],
    subscriptionDiscount: input.subscriptionDiscount ?? { mode: 'none' },
    subscriptionStatus: input.subscriptionStatus || SUBSCRIPTION_STATUS.TRIAL,
    subscriptionStartsAt: parseOptionalDate(input.subscriptionStartsAt) || new Date(),
    subscriptionEndsAt: parseOptionalDate(input.subscriptionEndsAt),
    workingHours: input.workingHours || defaultWorkingHours(),
  }
}

async function enrichClinic(clinic) {
  const [ownerMembership, specialties, patients, doctors] = await Promise.all([
    Membership.findOne({ clinicId: clinic._id, role: CLINIC_ROLE.OWNER, status: MEMBERSHIP_STATUS.ACTIVE }),
    Specialty.find({ clinicId: clinic._id, active: true }).sort({ name: 1 }),
    Patient.countDocuments({ clinicId: clinic._id }),
    Doctor.find({ clinicId: clinic._id }).select('firstName lastName status specialtyId specialtyIds'),
  ])

  let owner = null
  if (ownerMembership) {
    const user = await User.findById(ownerMembership.userId)
    if (user) {
      owner = {
        ...user.toSafeObject(),
        membership: ownerMembership.toSafeObject(),
      }
    }
  }

  return {
    ...(await clinicExtras(clinic._id)),
    clinic: clinic.toSafeObject(),
    owner,
    specialties: specialties.map((item) => item.toSafeObject()),
    patients,
    doctors: doctors.map((doctor) => ({
      id: doctor._id.toString(),
      firstName: doctor.firstName,
      lastName: doctor.lastName,
      status: doctor.status,
      specialtyId: doctor.specialtyId?.toString(),
      specialtyIds: doctor.allSpecialtyIds(),
    })),
  }
}

async function listOwnersByClinicIds(clinicIds) {
  const memberships = await Membership.find({
    clinicId: { $in: clinicIds },
    role: CLINIC_ROLE.OWNER,
    status: MEMBERSHIP_STATUS.ACTIVE,
  })
  const users = await User.find({ _id: { $in: memberships.map((item) => item.userId) } })
  const userMap = new Map(users.map((user) => [user._id.toString(), user]))
  const map = new Map()
  for (const membership of memberships) {
    const user = userMap.get(membership.userId.toString())
    if (user) {
      map.set(membership.clinicId.toString(), {
        id: user._id.toString(),
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
      })
    }
  }
  return map
}

export async function platformStats() {
  const [totalClinics, activeClinics, trialClinics, suspendedClinics, clinics] = await Promise.all([
    Clinic.countDocuments(),
    Clinic.countDocuments({ status: CLINIC_STATUS.ACTIVE }),
    Clinic.countDocuments({ status: CLINIC_STATUS.TRIAL }),
    Clinic.countDocuments({ status: CLINIC_STATUS.SUSPENDED }),
    Clinic.find().sort({ createdAt: -1 }).limit(8),
  ])

  const arr = await Clinic.aggregate([
    { $match: { status: CLINIC_STATUS.ACTIVE } },
    // A monthly clinic's fee counts twelve times towards the year.
    { $group: { _id: null, total: { $sum: { $cond: [{ $eq: ['$plan', 'monthly'] }, { $multiply: ['$annualFee', 12] }, '$annualFee'] } } } },
  ])

  return {
    totalClinics,
    activeClinics,
    trialClinics,
    suspendedClinics,
    arr: arr[0]?.total || 0,
    clinics: clinics.map((item) => item.toSafeObject()),
    ...(await overviewExtras()),
    demoVisits: await demoVisitStats(),
  }
}

export async function listPlatformClinics({ page, limit, skip, search, status, subscriptionStatus, due }) {
  const filter = { ...(await dueFilter(due)) }
  if (status) {
    filter.status = status
  }
  if (subscriptionStatus) {
    filter.subscriptionStatus = subscriptionStatus
  }
  if (search) {
    const pattern = escapeRegExp(String(search).trim())
    filter.$or = [
      { name: new RegExp(pattern, 'i') },
      { slug: new RegExp(pattern, 'i') },
      { email: new RegExp(pattern, 'i') },
      { city: new RegExp(pattern, 'i') },
    ]
  }

  const [items, total] = await Promise.all([
    Clinic.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Clinic.countDocuments(filter),
  ])

  const owners = await listOwnersByClinicIds(items.map((item) => item._id))
  const specialtyGroups = await Specialty.aggregate([
    { $match: { clinicId: { $in: items.map((item) => item._id) }, active: true } },
    { $group: { _id: '$clinicId', names: { $push: '$name' } } },
  ])
  const specialtyMap = new Map(specialtyGroups.map((item) => [item._id.toString(), item.names]))
  const ids = items.map((item) => item._id)
  const [activity, patientCounts] = await Promise.all([activityByClinic(ids), patientCountsByClinic(ids)])

  return {
    items: items.map((clinic) => ({
      ...clinic.toSafeObject(),
      owner: owners.get(clinic._id.toString()) || null,
      specialties: specialtyMap.get(clinic._id.toString()) || [],
      patients: patientCounts.get(clinic._id.toString()) || 0,
      recentAppointments: activity.get(clinic._id.toString())?.recentAppointments || 0,
      lastActivityAt: activity.get(clinic._id.toString())?.lastActivityAt ?? null,
    })),
    total,
    page,
    limit,
  }
}

export async function getPlatformClinic(clinicId) {
  const clinic = await Clinic.findById(clinicId)
  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }
  return enrichClinic(clinic)
}

export async function createPlatformClinic(input, actor) {
  const slug = input.slug.toLowerCase().trim()
  const existingSlug = await Clinic.findOne({ slug })
  if (existingSlug) {
    throw new ApiError(409, 'Clinic slug is already taken')
  }

  let createdUserId = null
  let createdClinicId = null
  let createdMembershipId = null
  let createdSpecialtyIds = []
  let createdClinic = null

  try {
    const result = await runInTransaction(async (session) => {
      const { user, created } = await resolveOwner(input.owner, session)
      if (created) {
        createdUserId = user._id.toString()
      }

      const [clinic] = await Clinic.create(
        [clinicPayloadFromInput({ ...input, slug })],
        session ? { session } : undefined,
      )
      createdClinicId = clinic._id.toString()

      const duplicateMembership = await Membership.findOne({
        userId: user._id,
        clinicId: clinic._id,
      }).session(session)

      if (duplicateMembership) {
        throw new ApiError(409, 'Owner membership already exists for this clinic')
      }

      const [membership] = await Membership.create([{
        userId: user._id,
        clinicId: clinic._id,
        role: CLINIC_ROLE.OWNER,
        status: MEMBERSHIP_STATUS.ACTIVE,
      }], session ? { session } : undefined)
      createdMembershipId = membership._id.toString()

      assertSpecialtiesForType(input.type, input.specialties)
      const specialties = await createSpecialties(clinic._id, input.specialties, session)
      createdSpecialtyIds = specialties.map((item) => item.id)

      createdClinic = clinic
      return {
        clinic: clinic.toSafeObject(),
        owner: {
          ...user.toSafeObject(),
          membership: membership.toSafeObject(),
        },
        specialties,
      }
    })
    if (actor) await logPlatform(actor, 'clinic.create', createdClinic, input.owner?.email ?? '')
    return result
  } catch (error) {
    await cleanupPartialCreate({
      createdUserId,
      createdClinicId,
      createdMembershipId,
      createdSpecialtyIds,
    })
    throw error
  }
}

async function cleanupPartialCreate({
  createdUserId,
  createdClinicId,
  createdMembershipId,
  createdSpecialtyIds,
}) {
  if (createdSpecialtyIds.length > 0) {
    await Specialty.deleteMany({ _id: { $in: createdSpecialtyIds } })
  }
  if (createdMembershipId) {
    await Membership.findByIdAndDelete(createdMembershipId)
  }
  if (createdClinicId) {
    await Clinic.findByIdAndDelete(createdClinicId)
  }
  if (createdUserId) {
    await User.findByIdAndDelete(createdUserId)
  }
}

export async function updatePlatformClinic(clinicId, input, actor) {
  const clinic = await Clinic.findById(clinicId)
  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }

  if (input.slug) {
    const slug = input.slug.toLowerCase().trim()
    const conflict = await Clinic.findOne({ slug, _id: { $ne: clinicId } })
    if (conflict) {
      throw new ApiError(409, 'Clinic slug is already taken')
    }
    clinic.slug = slug
  }

  const assignable = [
    'name',
    'description',
    'logo',
    'phone',
    'email',
    'website',
    'address',
    'area',
    'buildingNumber',
    'mapsUrl',
    'city',
    'country',
    'timezone',
    'status',
    'plan',
    'annualFee',
    'subscriptionDiscount',
    'subscriptionStatus',
    'workingHours',
    'structure',
  ]

  for (const key of assignable) {
    if (input[key] !== undefined) {
      clinic[key] = key === 'email' ? String(input[key]).toLowerCase() : input[key]
    }
  }

  if (input.subscriptionStartsAt !== undefined) {
    clinic.subscriptionStartsAt = parseOptionalDate(input.subscriptionStartsAt) || clinic.subscriptionStartsAt
  }
  if (input.subscriptionEndsAt !== undefined) {
    clinic.subscriptionEndsAt = parseOptionalDate(input.subscriptionEndsAt)
  }

  await clinic.save()

  let specialties
  if (input.specialties) {
    assertSpecialtiesForType(clinic.type, input.specialties)
    specialties = await syncSpecialties(clinic._id, input.specialties, null)
  } else {
    specialties = await Specialty.find({ clinicId: clinic._id, active: true }).sort({ name: 1 })
    specialties = specialties.map((item) => item.toSafeObject())
  }

  if (actor) await logPlatform(actor, 'clinic.update', clinic, Object.keys(input).join(', '))
  const details = await enrichClinic(clinic)
  return {
    ...details,
    specialties,
  }
}

export async function updatePlatformClinicStatus(clinicId, status, actor) {
  const clinic = await Clinic.findById(clinicId)
  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }
  clinic.status = status
  await clinic.save()
  if (actor) await logPlatform(actor, 'clinic.status', clinic, status)
  return enrichClinic(clinic)
}

export async function deletePlatformClinic(clinicId, actor) {
  const clinic = await Clinic.findById(clinicId)
  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }
  const [patients, appointments] = await Promise.all([
    Patient.countDocuments({ clinicId }),
    Appointment.countDocuments({ clinicId }),
  ])
  if (patients > 0 || appointments > 0) {
    throw new ApiError(409, 'Clinic has clinical records')
  }
  await Promise.all([
    Membership.deleteMany({ clinicId }),
    Doctor.deleteMany({ clinicId }),
    Service.deleteMany({ clinicId }),
    Specialty.deleteMany({ clinicId }),
  ])
  await clinic.deleteOne()
  await ClinicLogo.deleteOne({ clinicId })
  if (actor) await logPlatform(actor, 'clinic.delete', clinic)
  return { id: clinicId }
}
