import { env } from '../config/env.js'
import { ApiError } from '../utils/api-error.js'

export function errorHandler(error, _req, res, _next) {
  let statusCode = error.statusCode || 500
  let message = error.message || 'Internal server error'
  let errors = error.errors || []

  if (error.name === 'ValidationError') {
    statusCode = 400
    message = 'Validation failed'
    errors = Object.values(error.errors || {}).map((item) => ({
      path: item.path,
      message: item.message,
    }))
  } else if (error.code === 11000) {
    statusCode = 409
    message = 'Duplicate record'
    errors = [{ path: Object.keys(error.keyPattern || {}).join('.'), message: 'Already exists' }]
  } else if (error.name === 'CastError') {
    statusCode = 400
    message = 'Invalid identifier'
  } else if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    statusCode = 401
    message = 'Invalid or expired token'
  }

  if (!(error instanceof ApiError) && statusCode === 500 && env.isProduction) {
    message = 'Internal server error'
    errors = []
  }

  if (statusCode >= 500) {
    console.error(error)
  }

  res.status(statusCode).json({
    success: false,
    message,
    errors,
  })
}
