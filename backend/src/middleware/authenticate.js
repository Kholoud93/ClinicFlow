import crypto from 'node:crypto'
import { ACCOUNT_STATUS } from '../constants/roles.js'
import { RevokedSession } from '../modules/auth/revoked-session.model.js'
import { User } from '../modules/users/user.model.js'
import { ApiError } from '../utils/api-error.js'
import { verifyAccessToken } from '../utils/tokens.js'
import { asyncHandler } from '../utils/async-handler.js'

export function hashAccessToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication required')
  }

  const token = header.slice('Bearer '.length).trim()
  const payload = verifyAccessToken(token)
  if (payload.purpose) {
    // A two-factor challenge (or any special-purpose token) is not a session.
    throw new ApiError(401, 'Authentication required')
  }
  const [user, revoked] = await Promise.all([
    User.findById(payload.sub),
    RevokedSession.exists({ tokenHash: hashAccessToken(token) }),
  ])

  if (!user || user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(401, 'Authentication required')
  }

  // This sign-in was ended with "Log out".
  if (revoked) {
    throw new ApiError(401, 'Session expired, please sign in again')
  }

  // A password change or reset signs the user out of every existing session.
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
    throw new ApiError(401, 'Session expired, please sign in again')
  }

  // So does "Log out of all devices", this one included.
  if (user.sessionsRevokedAt && payload.iat * 1000 <= user.sessionsRevokedAt.getTime()) {
    throw new ApiError(401, 'Session expired, please sign in again')
  }

  req.user = user
  req.accessSession = { token, expiresAt: new Date(payload.exp * 1000) }
  next()
})
