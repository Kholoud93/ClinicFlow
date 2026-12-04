import nodemailer from 'nodemailer'
import { env } from '../config/env.js'

let transport = null

function getTransport() {
  if (!env.smtp.host) {
    return null
  }
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.password } : undefined,
      // Fail fast instead of hanging a request for minutes when the SMTP
      // server cannot be reached (for example a blocked outbound port).
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    })
  }
  return transport
}

/**
 * Sends an email through SMTP. Without SMTP settings (local development) the
 * message is printed to the server console instead, so links can be followed.
 */
export async function sendMail({ to, subject, text }) {
  const mailer = getTransport()
  if (!mailer) {
    if (env.isProduction) {
      console.error(`[mail] SMTP is not configured; could not send "${subject}"`)
    } else {
      console.info(`[mail] (not sent, SMTP not configured)\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`)
    }
    return
  }
  await mailer.sendMail({ from: env.smtp.from, to, subject, text })
}
