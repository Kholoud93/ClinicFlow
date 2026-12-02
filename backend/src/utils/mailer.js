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
