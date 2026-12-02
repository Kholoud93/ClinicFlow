import { ZodError } from 'zod'
import { ApiError } from '../utils/api-error.js'

function assignValidated(req, key, value) {
  try {
    req[key] = value
  } catch {
    Object.defineProperty(req, key, {
      value,
      writable: true,
      enumerable: true,
      configurable: true,
    })
  }
}

export function validate(schema) {
  return (req, _res, next) => {
    try {
      const parsed = schema.parse({
        body: req.body,
        params: req.params,
        query: req.query,
      })
      if (parsed.body !== undefined) {
        assignValidated(req, 'body', parsed.body)
      }
      if (parsed.params !== undefined) {
        assignValidated(req, 'params', parsed.params)
      }
      if (parsed.query !== undefined) {
        assignValidated(req, 'query', parsed.query)
      }
      next()
    } catch (error) {
      if (error instanceof ZodError) {
        next(new ApiError(400, 'Validation failed', error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }))))
        return
      }
      next(error)
    }
  }
}
