import { ACCOUNT_STATUS } from '../constants/roles.js'
import { User } from '../modules/users/user.model.js'
import { ApiError } from '../utils/api-error.js'
import { verifyAccessToken } from '../utils/tokens.js'
import { asyncHandler } from '../utils/async-handler.js'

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
  const user = await User.findById(payload.sub)

  if (!user || user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(401, 'Authentication required')
  }

  // A password change or reset signs the user out of every existing session.
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
    throw new ApiError(401, 'Session expired, please sign in again')
  }

  req.user = user
  next()
})
