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

async function sendWithResend({ to, subject, text }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.resendApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.smtp.from, to: [to], subject, text }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Resend API responded ${response.status}: ${detail.slice(0, 300)}`)
  }
}

/**
 * Sends an email through Resend's API (RESEND_API_KEY) or SMTP. Without
 * either (local development) the message is printed to the server console
 * instead, so links can be followed.
 */
export async function sendMail({ to, subject, text }) {
  if (env.resendApiKey) {
    await sendWithResend({ to, subject, text })
    return
  }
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
