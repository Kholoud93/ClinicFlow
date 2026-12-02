import { ACCOUNT_STATUS, CLINIC_ROLE, MEMBERSHIP_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { comparePassword, hashPassword } from '../../utils/password.js'
import { signAccessToken } from '../../utils/tokens.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Membership } from '../memberships/membership.model.js'
import { User } from '../users/user.model.js'

async function membershipsForUser(userId) {
  const memberships = await Membership.find({
    userId,
    status: MEMBERSHIP_STATUS.ACTIVE,
  }).lean()

  const clinicIds = memberships.map((item) => item.clinicId)
  const clinics = await Clinic.find({ _id: { $in: clinicIds } })
  const clinicMap = new Map(clinics.map((clinic) => [clinic._id.toString(), clinic]))

  return memberships
    .map((membership) => {
      const clinic = clinicMap.get(membership.clinicId.toString())
      if (!clinic) {
        return null
      }
      return {
        id: membership._id.toString(),
        role: membership.role,
        status: membership.status,
        clinic: clinic.toSafeObject(),
      }
    })
    .filter(Boolean)
}

export async function registerUser(input) {
  const existing = await User.findOne({ email: input.email.toLowerCase() })
  if (existing) {
    throw new ApiError(409, 'Email is already registered')
  }

  const user = await User.create({
    fullName: input.fullName,
    email: input.email.toLowerCase(),
    phone: input.phone,
    passwordHash: await hashPassword(input.password),
    accountStatus: ACCOUNT_STATUS.ACTIVE,
  })

  const token = signAccessToken({ sub: user._id.toString() })
  return {
    token,
    user: user.toSafeObject(),
    memberships: [],
  }
}

export async function loginUser(input) {
  const user = await User.findOne({ email: input.email.toLowerCase() }).select('+passwordHash')
  if (!user) {
    throw new ApiError(401, 'Invalid email or password')
  }

  const valid = await comparePassword(input.password, user.passwordHash)
  if (!valid) {
    throw new ApiError(401, 'Invalid email or password')
  }

  if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(403, 'Account is disabled')
  }

  const token = signAccessToken({ sub: user._id.toString() })
  const memberships = await membershipsForUser(user._id)
  return {
    token,
    user: user.toSafeObject(),
    memberships,
  }
}

export async function getCurrentUser(user) {
  const memberships = await membershipsForUser(user._id)
  return {
    user: user.toSafeObject(),
    memberships,
  }
}

export async function selectActiveClinic(user, clinicId) {
  const membership = await Membership.findOne({
    userId: user._id,
    clinicId,
    status: MEMBERSHIP_STATUS.ACTIVE,
  })
  if (!membership) {
    throw new ApiError(403, 'You are not a member of this clinic')
  }

  const clinic = await Clinic.findById(clinicId)
  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }

  return {
    clinic: clinic.toSafeObject(),
    membership: membership.toSafeObject(),
  }
}

export async function createClinicWithOwner(user, input) {
  const slug = input.slug.toLowerCase().trim()
  const existing = await Clinic.findOne({ slug })
  if (existing) {
    throw new ApiError(409, 'Clinic slug is already taken')
  }

  const clinic = await Clinic.create({
    name: input.name,
    slug,
    type: input.type || 'general',
    description: input.description || '',
    phone: input.phone,
    email: input.email.toLowerCase(),
    address: input.address,
    city: input.city,
    country: 'Egypt',
    timezone: input.timezone || 'Africa/Cairo',
    workingHours: input.workingHours,
  })

  const membership = await Membership.create({
    userId: user._id,
    clinicId: clinic._id,
    role: CLINIC_ROLE.OWNER,
    status: MEMBERSHIP_STATUS.ACTIVE,
  })

  return {
    clinic: clinic.toSafeObject(),
    membership: membership.toSafeObject(),
  }
}
