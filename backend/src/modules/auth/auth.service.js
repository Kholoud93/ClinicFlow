import mongoose from 'mongoose'
import crypto from 'node:crypto'
import { env } from '../../config/env.js'
import { ACCOUNT_STATUS, CLINIC_ROLE, MEMBERSHIP_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { comparePassword, hashPassword } from '../../utils/password.js'
import { sendMail } from '../../utils/mailer.js'
import { signAccessToken, signTwoFactorChallenge, verifyTwoFactorChallenge } from '../../utils/tokens.js'
import {
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateSecret,
  hashRecoveryCode,
  otpauthUrl,
  verifyTotp,
} from '../../utils/totp.js'
import { Clinic } from '../clinics/clinic.model.js'
import { countDemoVisit, isPublicDemoEmail } from '../demo/public-demo.js'
import { Membership } from '../memberships/membership.model.js'
import { UserPhoto } from '../users/user-photo.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { parseImageDataUrl } from '../../utils/image-upload.js'
import { User } from '../users/user.model.js'
import { hashAccessToken } from '../../middleware/authenticate.js'
import { PushSubscription } from '../push/push.model.js'
import { RevokedSession } from './revoked-session.model.js'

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

  const token = signAccessToken(user)
  return {
    token,
    user: user.toSafeObject(),
    memberships: [],
  }
}

let missingHash = null
/** A hash made once with the same cost as real ones, checked when no account has the email. */
function missingAccountHash() {
  missingHash ??= hashPassword(crypto.randomBytes(16).toString('hex'))
  return missingHash
}

export async function loginUser(input) {
  const user = await User.findOne({ email: input.email.toLowerCase() }).select('+passwordHash')
  if (!user) {
    // Same work as a wrong password, so the response time doesn't tell which emails have accounts.
    await comparePassword(input.password, await missingAccountHash())
    throw new ApiError(401, 'Invalid email or password')
  }

  const valid = await comparePassword(input.password, user.passwordHash)
  if (!valid) {
    throw new ApiError(401, 'Invalid email or password')
  }

  if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(403, 'Account is disabled')
  }

  if (user.twoFactor?.enabled) {
    // The password was right; the app code comes next, at /auth/login/two-factor.
    return { twoFactorRequired: true, challengeToken: signTwoFactorChallenge(user._id.toString()) }
  }
  if (isPublicDemoEmail(user.email)) await countDemoVisit(user.email)
  return sessionFor(user)
}

async function sessionFor(user) {
  return {
    token: signAccessToken(user),
    user: user.toSafeObject(),
    memberships: await membershipsForUser(user._id),
    invitations: await listInvitations(user),
  }
}

/** Clinics that added this existing account as staff, waiting for the account's owner to accept. */
export async function listInvitations(user) {
  // The demo sign-ins are shared with everyone; they never show another clinic's name.
  if (isPublicDemoEmail(user.email)) return []
  const pending = await Membership.find({ userId: user._id, status: MEMBERSHIP_STATUS.INVITED, needsAcceptance: true })
  const clinics = await Clinic.find({ _id: { $in: pending.map((item) => item.clinicId) } }).select('name')
  const names = new Map(clinics.map((clinic) => [clinic._id.toString(), clinic.name]))
  return pending
    .filter((item) => names.has(item.clinicId.toString()))
    .map((item) => ({ id: item._id.toString(), role: item.role, clinic: { id: item.clinicId.toString(), name: names.get(item.clinicId.toString()) } }))
}

/** The signed-in account's owner accepts or declines a clinic's invitation. */
export async function answerInvitation(user, membershipId, accept) {
  const membership = await Membership.findOne({ _id: membershipId, userId: user._id, status: MEMBERSHIP_STATUS.INVITED, needsAcceptance: true })
  if (!membership) {
    throw new ApiError(404, 'Invitation not found')
  }
  if (!accept) {
    await membership.deleteOne()
    return { id: membershipId, accepted: false }
  }
  membership.status = MEMBERSHIP_STATUS.ACTIVE
  membership.needsAcceptance = false
  await membership.save()
  return { id: membershipId, accepted: true, memberships: await membershipsForUser(user._id) }
}

const TWO_FACTOR_FIELDS = '+twoFactor.secret +twoFactor.pendingSecret +twoFactor.recoveryCodes +twoFactor.lastStep'

/**
 * Checks an authenticator code, or a recovery code (used up on success).
 * Saves the account when it changes; returns whether the code was right.
 */
// Each code is used up in one atomic update, so two requests sent together can't both use it.
async function checkSecondFactor(account, code) {
  const step = verifyTotp(decryptSecret(account.twoFactor.secret), code, account.twoFactor.lastStep ?? -1)
  if (step !== null) {
    const used = await User.updateOne(
      { _id: account._id, $or: [{ 'twoFactor.lastStep': { $lt: step } }, { 'twoFactor.lastStep': null }] },
      { $set: { 'twoFactor.lastStep': step } },
    )
    if (used.modifiedCount !== 1) return false
    account.twoFactor.lastStep = step
    return true
  }
  const hash = hashRecoveryCode(String(code))
  if (!account.twoFactor.recoveryCodes.includes(hash)) return false
  const used = await User.updateOne({ _id: account._id, 'twoFactor.recoveryCodes': hash }, { $pull: { 'twoFactor.recoveryCodes': hash } })
  if (used.modifiedCount !== 1) return false
  account.twoFactor.recoveryCodes = account.twoFactor.recoveryCodes.filter((item) => item !== hash)
  return true
}

export async function completeTwoFactorLogin({ challengeToken, code }) {
  let payload
  try {
    payload = verifyTwoFactorChallenge(challengeToken)
  } catch {
    throw new ApiError(401, 'Sign-in expired, please enter your password again')
  }
  const account = await User.findById(payload.sub).select(TWO_FACTOR_FIELDS)
  if (!account || account.accountStatus !== ACCOUNT_STATUS.ACTIVE || !account.twoFactor?.enabled) {
    throw new ApiError(401, 'Sign-in expired, please enter your password again')
  }
  if (!(await checkSecondFactor(account, code))) {
    throw new ApiError(401, 'The code is not correct')
  }
  return sessionFor(account)
}

/** Starts setup: a new secret to scan, not active until a code from it is confirmed. */
export async function startTwoFactorSetup(user) {
  const account = await User.findById(user._id).select(TWO_FACTOR_FIELDS)
  if (account.twoFactor?.enabled) {
    throw new ApiError(409, 'Two-step verification is already on')
  }
  const secret = generateSecret()
  account.twoFactor.pendingSecret = encryptSecret(secret)
  await account.save()
  return { secret, otpauthUrl: otpauthUrl({ secret, account: account.email, issuer: 'Eyadix' }) }
}

export async function enableTwoFactor(user, { code }) {
  const account = await User.findById(user._id).select(TWO_FACTOR_FIELDS)
  if (account.twoFactor?.enabled) {
    throw new ApiError(409, 'Two-step verification is already on')
  }
  if (!account.twoFactor?.pendingSecret) {
    throw new ApiError(400, 'Start the setup first')
  }
  const secret = decryptSecret(account.twoFactor.pendingSecret)
  const step = verifyTotp(secret, code)
  if (step === null) {
    throw new ApiError(400, 'The code is not correct', [{ path: 'code', message: 'The code is not correct' }])
  }
  const recoveryCodes = generateRecoveryCodes()
  account.twoFactor.enabled = true
  account.twoFactor.secret = encryptSecret(secret)
  account.twoFactor.pendingSecret = null
  account.twoFactor.recoveryCodes = recoveryCodes.map(hashRecoveryCode)
  account.twoFactor.lastStep = step
  account.twoFactor.enabledAt = new Date()
  await account.save()
  // Shown once; only their hashes are kept.
  return { recoveryCodes, user: account.toSafeObject() }
}

/** Turning it off needs the password and a current code (or a recovery code). */
export async function disableTwoFactor(user, { password, code }) {
  const account = await User.findById(user._id).select(`+passwordHash ${TWO_FACTOR_FIELDS}`)
  if (!account.twoFactor?.enabled) {
    throw new ApiError(409, 'Two-step verification is already off')
  }
  if (!(await comparePassword(password, account.passwordHash))) {
    throw new ApiError(400, 'Current password is incorrect', [{ path: 'password', message: 'Current password is incorrect' }])
  }
  if (!(await checkSecondFactor(account, code))) {
    throw new ApiError(400, 'The code is not correct', [{ path: 'code', message: 'The code is not correct' }])
  }
  account.twoFactor = { enabled: false, secret: null, pendingSecret: null, recoveryCodes: [], lastStep: -1, enabledAt: null }
  await account.save()
  return { user: account.toSafeObject() }
}

export async function getCurrentUser(user) {
  const memberships = await membershipsForUser(user._id)
  return {
    user: user.toSafeObject(),
    memberships,
    invitations: await listInvitations(user),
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

export async function createClinicWithOwner(user, input, { publicDemo = false } = {}) {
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
    isPublicDemo: publicDemo,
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

function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

// Always succeeds, so the response does not reveal whether an email has an
// account. Only the newest link works, and only for a limited time.
export async function requestPasswordReset({ email }) {
  // The shared demo sign-ins keep the password shown on the login page.
  if (isPublicDemoEmail(email)) return
  const user = await User.findOne({ email: email.toLowerCase() })
  if (!user || user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    return
  }
  const token = crypto.randomBytes(32).toString('hex')
  user.passwordResetTokenHash = hashResetToken(token)
  user.passwordResetExpiresAt = new Date(Date.now() + env.passwordResetMinutes * 60 * 1000)
  await user.save()

  const link = `${env.appUrl}/reset-password?token=${token}`
  // Send in the background: the response must not wait on SMTP (slow servers
  // would hang the form and the timing would reveal which emails exist).
  sendMail({
    to: user.email,
    subject: 'Reset your Eyadix password',
    text: [
      `Hello ${user.fullName},`,
      '',
      'We received a request to reset your Eyadix password. Open this link to choose a new one:',
      link,
      '',
      `The link works once and expires in ${env.passwordResetMinutes} minutes.`,
      'If you did not ask for this, you can ignore this email; your password stays the same.',
    ].join('\n'),
  }).catch((error) => {
    console.error(`[mail] password reset email to user ${user._id} failed: ${error.message}`)
  })
}

export async function resetPassword({ token, password }) {
  const user = await User.findOne({
    passwordResetTokenHash: hashResetToken(token),
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpiresAt')
  if (!user || user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(400, 'This reset link is invalid or has expired')
  }
  user.passwordHash = await hashPassword(password)
  user.passwordResetTokenHash = null
  user.passwordResetExpiresAt = null
  user.passwordChangedAt = new Date()
  user.endAllSessions()
  await user.save()
  await PushSubscription.deleteMany({ userId: user._id })
}

export async function updateProfile(user, input) {
  user.fullName = input.fullName
  await user.save()
  return { user: user.toSafeObject() }
}

export const PHOTO_MAX_BYTES = 300 * 1024

/** Saves the member's own profile photo and points their account at its public address. */
export async function saveProfilePhoto(user, dataUrl, publicBase) {
  const { contentType, data } = parseImageDataUrl(dataUrl, PHOTO_MAX_BYTES, 'The photo is too large')
  await UserPhoto.findOneAndUpdate({ userId: user._id }, { contentType, data }, { upsert: true })
  user.photo = `${publicBase}/public/photos/${user._id}?v=${Date.now()}`
  await user.save()
  // The member's clinician profiles show the same photo (on the booking page too).
  await Doctor.updateMany({ userId: user._id }, { photo: user.photo })
  return { user: user.toSafeObject() }
}

export async function removeProfilePhoto(user) {
  await UserPhoto.deleteOne({ userId: user._id })
  user.photo = ''
  await user.save()
  await Doctor.updateMany({ userId: user._id }, { photo: '' })
  return { user: user.toSafeObject() }
}

export async function readProfilePhoto(userId) {
  const photo = mongoose.isValidObjectId(userId) ? await UserPhoto.findOne({ userId }) : null
  if (!photo) {
    throw new ApiError(404, 'Photo not found')
  }
  return photo
}

export async function changePassword(user, { currentPassword, newPassword }) {
  const account = await User.findById(user._id).select('+passwordHash')
  if (!account || !(await comparePassword(currentPassword, account.passwordHash))) {
    throw new ApiError(400, 'Current password is incorrect', [
      { path: 'currentPassword', message: 'Current password is incorrect' },
    ])
  }
  account.passwordHash = await hashPassword(newPassword)
  account.passwordChangedAt = new Date()
  account.endAllSessions()
  await account.save()
  // The signed-out devices stop getting notices too (this one subscribes again itself).
  await PushSubscription.deleteMany({ userId: account._id })
  // Older tokens stop working after a password change, so hand back a new one.
  return { token: signAccessToken(account) }
}

/**
 * "Log out": this sign-in's token is refused from now until it would have expired,
 * and this device (its push address, when the app sends it) stops getting notices.
 */
export async function endSession(user, session, pushEndpoint) {
  if (pushEndpoint) await PushSubscription.deleteOne({ endpoint: pushEndpoint, userId: user._id })
  if (!session || session.expiresAt <= new Date()) return
  await RevokedSession.updateOne(
    { tokenHash: hashAccessToken(session.token) },
    { $setOnInsert: { expiresAt: session.expiresAt } },
    { upsert: true },
  )
}

/** "Log out of all devices": every sign-in so far ends, this one included, and no device gets notices. */
export async function endAllSessions(user) {
  await User.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 } })
  await PushSubscription.deleteMany({ userId: user._id })
}
