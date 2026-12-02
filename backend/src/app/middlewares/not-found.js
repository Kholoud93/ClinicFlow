import { ApiError } from '../../utils/api-error.js'

export function notFound(_req, _res, next) {
  next(new ApiError(404, 'Not found'))
}
