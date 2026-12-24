import cors from 'cors'
import express from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { env } from './config/env.js'
import { errorHandler } from './middleware/error-handler.js'
import { notFound } from './middleware/not-found.js'
import { apiRouter } from './routes/index.js'

/** `demoBuilder`: the private copy the public demo is built through (see modules/demo). */
export function createApp({ demoBuilder = false } = {}) {
  const app = express()
  app.locals.demoBuilder = demoBuilder

  app.disable('x-powered-by')
  if (env.trustProxy > 0) {
    app.set('trust proxy', env.trustProxy)
  }
  app.use(helmet())
  app.use(cors({
    origin: env.clientOrigins.length > 1 ? env.clientOrigins : env.clientOrigin,
    exposedHeaders: ['RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset'],
  }))
  // A clinic's whole patient list comes in one request; everything else stays small.
  app.use('/api/v1/patients/import', express.json({ limit: '15mb' }))
  // Notes and examinations from another system arrive a batch at a time, each can be long.
  app.use(['/api/v1/medical-records/import', '/api/v1/examinations/import', '/api/v1/appointments/import'], express.json({ limit: '15mb' }))
  app.use(express.json({ limit: '1mb' }))
  app.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    // Counted per address, and a clinic's whole staff often shares one office connection.
    max: 3000,
    standardHeaders: true,
    legacyHeaders: false,
    // Uptime monitors call the health check every few minutes.
    skip: (req) => req.path === '/api/v1/health',
    message: { success: false, message: 'Too many requests', errors: [] },
  }))

  app.use('/api/v1', apiRouter)
  app.use(notFound)
  app.use(errorHandler)

  return app
}
