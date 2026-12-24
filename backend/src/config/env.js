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

const jwtSecret = required('JWT_SECRET')
if (nodeEnv === 'production' && (jwtSecret.length < 32 || jwtSecret.startsWith('replace-with'))) {
  throw new Error('JWT_SECRET must be a random value of at least 32 characters in production')
}

export const env = {
  nodeEnv,
  port,
  mongodbUri: required('MONGODB_URI'),
  clientOrigin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')[0].trim(),
  // Every address the web app is served from (Eyadix's own and clinics' own domains), comma-separated.
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((item) => item.trim().replace(/\/$/, '')).filter(Boolean),
  jwtSecret,
  // Encrypts authenticator secrets. Set it separately so rotating JWT_SECRET
  // does not lock out users who use two-step verification.
  twoFactorKey: process.env.TWO_FACTOR_KEY || `${jwtSecret}:two-factor`,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  isProduction: nodeEnv === 'production',
  // Number of proxies in front of the API (1 on Render, Railway or behind
  // Nginx), so rate limits see each visitor's address rather than the proxy's.
  trustProxy: Number(process.env.TRUST_PROXY || 0),
  // Public address of the web app, used in links sent by email.
  appUrl: (process.env.APP_URL || (process.env.CLIENT_ORIGIN || '').split(',')[0].trim() || 'http://localhost:5173').replace(/\/$/, ''),
  passwordResetMinutes: Number(process.env.PASSWORD_RESET_MINUTES || 30),
  // Emails patients a reminder before their appointment (checked every few minutes).
  remindersEnabled: process.env.REMINDERS_ENABLED !== 'false' && nodeEnv !== 'test',
  // Resend's HTTPS API. Preferred over SMTP when set, because some hosts
  // (Render's free plan among them) block outbound SMTP ports.
  resendApiKey: process.env.RESEND_API_KEY || '',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.MAIL_FROM || 'Eyadix <no-reply@eyadix.local>',
  },
}
