import mongoose from 'mongoose'
import { env } from '../config/env.js'
import { sendMail } from '../utils/mailer.js'
import { serverReport } from './lib/server-report.js'

/**
 * Emails REPORT_EMAIL how the clinic's own server is doing. Run from the host
 * by deploy/hostinger/server-report.sh: weekly in full, and daily with
 * --only-problems, which sends nothing while all is well.
 */

const onlyProblems = process.argv.includes('--only-problems')
const to = (process.env.REPORT_EMAIL || '').trim()
if (!to) {
  console.error('Set REPORT_EMAIL in .env to get the server report.')
  process.exit(1)
}

let report
try {
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 10000 })
  report = await serverReport({
    db: mongoose.connection.db,
    backupDir: process.env.BACKUP_DIR || '/backups',
    services: process.env.SERVICES || '',
    rebootRequired: process.env.REBOOT_REQUIRED === '1',
    domain: process.env.DOMAIN || '',
  })
} catch (error) {
  // The database did not answer at all: that is worth an email too.
  report = { subject: '⚠️ سيرفر العيادة: محتاج مراجعة', text: `- قاعدة البيانات مش بترد: ${error.message}`, problems: [error.message] }
} finally {
  await mongoose.disconnect().catch(() => {})
}

console.log(`${report.subject}\n${report.text}`)
if (!onlyProblems || report.problems.length) {
  await sendMail({ to, subject: report.subject, text: report.text })
  console.log(`Sent to ${to}`)
}
