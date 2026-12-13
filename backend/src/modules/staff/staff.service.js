import {
  ACCOUNT_STATUS,
  CLINIC_ROLE,
  MEMBERSHIP_STATUS,
} from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { assertClinicStaffRole } from '../clinics/clinic-type.js'
import { hashPassword } from '../../utils/password.js'
import { Membership } from '../memberships/membership.model.js'
import { User } from '../users/user.model.js'

function splitName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/)
  const firstName = parts[0] || ''
  const lastName = parts.slice(1).join(' ') || firstName
  return { firstName, lastName }
}

function toStaffMember(membership, user) {
  const { firstName, lastName } = splitName(user.fullName)
  return {
    id: membership._id.toString(),
    clinicId: membership.clinicId.toString(),
    userId: user._id.toString(),
    firstName,
    lastName,
    email: user.email,
    phone: user.phone,
    role: membership.role,
    status: membership.status === MEMBERSHIP_STATUS.INVITED ? 'invited' : membership.status,
    fullName: user.fullName,
    awaitingAcceptance: Boolean(membership.needsAcceptance),
  }
}

export async function listStaff(clinicId, { search } = {}) {
  const memberships = await Membership.find({ clinicId }).sort({ createdAt: -1 })
  const users = await User.find({ _id: { $in: memberships.map((item) => item.userId) } })
  const userMap = new Map(users.map((user) => [user._id.toString(), user]))

  let items = memberships
    .map((membership) => {
      const user = userMap.get(membership.userId.toString())
      if (!user) {
        return null
      }
      return toStaffMember(membership, user)
    })
    .filter(Boolean)

  if (search) {
    const term = search.toLowerCase()
    items = items.filter((item) =>
      `${item.fullName} ${item.email} ${item.phone}`.toLowerCase().includes(term))
  }

  return items
}

export async function createStaff(clinicId, input) {
  await assertClinicStaffRole(clinicId, input.role)
  const email = input.email.toLowerCase().trim()
  let user = await User.findOne({ email })
  let created = false
  if (!user) {
    // A new account needs its own temporary password; there is no shared default.
    if (!input.password) {
      throw new ApiError(400, 'Set a temporary password for the new account', [
        { path: 'password', message: 'Set a temporary password for the new account' },
      ])
    }
    user = await User.create({
      fullName: input.fullName,
      email,
      phone: input.phone,
      passwordHash: await hashPassword(input.password),
      accountStatus: ACCOUNT_STATUS.ACTIVE,
      isPlatformAdmin: false,
    })
    created = true
  } else if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(400, 'User account is disabled')
  }

  const existing = await Membership.findOne({ userId: user._id, clinicId })
  if (existing) {
    throw new ApiError(409, 'User is already a member of this clinic')
  }

  // An account that already existed is only invited: anyone can register an
  // email, so its owner must accept from their own account before it works here.
  const membership = await Membership.create({
    userId: user._id,
    clinicId,
    role: input.role,
    status: created ? input.status || MEMBERSHIP_STATUS.INVITED : MEMBERSHIP_STATUS.INVITED,
    needsAcceptance: !created,
  })

  return toStaffMember(membership, user)
}

export async function updateStaff(clinicId, membershipId, input, actorUserId = null) {
  const membership = await Membership.findOne({ _id: membershipId, clinicId })
  if (!membership) {
    throw new ApiError(404, 'Staff member not found')
  }
  if (membership.role === CLINIC_ROLE.OWNER) {
    // Nobody can switch the owner off, the owner included: the clinic would be left without one.
    if (input.status && input.status !== membership.status) {
      throw new ApiError(409, 'Cannot change the clinic owner status')
    }
  }

  const user = await User.findById(membership.userId)
  if (!user) {
    throw new ApiError(404, 'User not found')
  }

  if (membership.needsAcceptance && input.status === MEMBERSHIP_STATUS.ACTIVE) {
    throw new ApiError(409, 'This person must accept the invitation from their own account')
  }

  // Name and phone belong to the person's account, shared by every clinic they work at.
  // A clinic edits them only for an account it alone uses; the owner's only by the owner.
  const changesDetails = (input.fullName && input.fullName !== user.fullName) || (input.phone && input.phone !== user.phone)
  const isSelf = actorUserId && membership.userId.toString() === String(actorUserId)
  if (changesDetails && !isSelf) {
    if (membership.role === CLINIC_ROLE.OWNER) {
      throw new ApiError(403, 'Only the clinic owner can change their own details')
    }
    const elsewhere = await Membership.exists({ userId: user._id, clinicId: { $ne: clinicId } })
    if (elsewhere || membership.needsAcceptance || user.isPlatformAdmin) {
      throw new ApiError(403, 'This person manages their own name and phone from their account')
    }
  }

  // Every check runs before anything is saved, so a refused edit changes nothing.
  if (input.role) {
    await assertClinicStaffRole(clinicId, input.role)
    if (membership.role === CLINIC_ROLE.OWNER && input.role !== CLINIC_ROLE.OWNER) {
      throw new ApiError(400, 'Cannot change the clinic owner role')
    }
  }

  if (input.fullName) {
    user.fullName = input.fullName
  }
  if (input.phone) {
    user.phone = input.phone
  }
  await user.save()

  if (input.role) {
    if (input.role !== CLINIC_ROLE.OWNER) {
      membership.role = input.role
    }
  }
  if (input.status) {
    membership.status = input.status
  }
  await membership.save()

  return toStaffMember(membership, user)
}

export async function deleteStaff(clinicId, membershipId, actorUserId) {
  const membership = await Membership.findOne({ _id: membershipId, clinicId })
  if (!membership) {
    throw new ApiError(404, 'Staff member not found')
  }
  if (membership.role === CLINIC_ROLE.OWNER) {
    throw new ApiError(409, 'Cannot delete the clinic owner')
  }
  if (actorUserId && membership.userId.toString() === String(actorUserId)) {
    throw new ApiError(409, 'Cannot delete your own account')
  }
  await membership.deleteOne()
  return { id: membershipId }
}
