import { CLINIC_ROLE } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { Membership } from '../memberships/membership.model.js'
import { User } from '../users/user.model.js'

/**
 * Dollar sessions (services priced in USD, for patients abroad) are the clinic
 * owner's own: other doctors and therapists neither give them nor are paid in
 * dollars. A clinician profile is the owner's when it is linked to, or carries
 * the email of, one of the clinic's owners.
 */
export async function isOwnerClinician(clinicId, { userId, email }) {
  const owners = await Membership.find({ clinicId, role: CLINIC_ROLE.OWNER }).select('userId')
  if (!owners.length) return false
  if (userId && owners.some((item) => item.userId.toString() === userId.toString())) return true
  if (!email) return false
  return Boolean(await User.exists({ _id: { $in: owners.map((item) => item.userId) }, email: String(email).toLowerCase() }))
}

export const OWNER_ONLY_DOLLARS = 'Dollar sessions are for the clinic owner only'

export async function assertDollarServicesAllowed(clinicId, clinician, services) {
  if (!services.some((service) => service.currency === 'USD')) return
  if (await isOwnerClinician(clinicId, clinician)) return
  throw new ApiError(400, OWNER_ONLY_DOLLARS, [{ path: 'serviceIds', message: OWNER_ONLY_DOLLARS }])
}
