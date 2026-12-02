import { env } from '../../config/env.js'

export function errorHandler(error, _req, res, _next) {
  const statusCode = error.statusCode || 500
  const message = statusCode === 500 && env.isProduction
    ? 'Internal server error'
    : error.message || 'Internal server error'

  if (statusCode === 500) {
    console.error(error)
  }

  res.status(statusCode).json({ message })
}
