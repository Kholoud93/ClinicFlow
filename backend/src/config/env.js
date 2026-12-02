import dotenv from 'dotenv'

dotenv.config()

function required(name) {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing environment variable ${name}`)
  }
  return value
}

const nodeEnv = process.env.NODE_ENV || 'development'
const port = Number(process.env.PORT || 5000)

if (!Number.isInteger(port) || port <= 0) {
  throw new Error('PORT must be a positive integer')
}

export const env = {
  nodeEnv,
  port,
  mongodbUri: required('MONGODB_URI'),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  isProduction: nodeEnv === 'production',
  // Public address of the web app, used in links sent by email.
  appUrl: (process.env.APP_URL || process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/$/, ''),
  passwordResetMinutes: Number(process.env.PASSWORD_RESET_MINUTES || 30),
  // Emails patients a reminder before their appointment (checked every few minutes).
  remindersEnabled: process.env.REMINDERS_ENABLED !== 'false' && nodeEnv !== 'test',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.MAIL_FROM || 'ClinicFlow <no-reply@clinicflow.local>',
  },
}
