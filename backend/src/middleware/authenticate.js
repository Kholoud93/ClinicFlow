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
  const user = await User.findById(payload.sub)

  if (!user || user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(401, 'Authentication required')
  }

  req.user = user
  next()
})
