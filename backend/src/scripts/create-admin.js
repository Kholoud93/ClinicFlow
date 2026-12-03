// Creates the first platform admin on a live database, without touching any
// other data (unlike the seed, which wipes everything).
//
//   ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PHONE=01000000000 npm run create-admin
//
// Set ADMIN_PASSWORD too, or a strong one is generated and printed once.
// If the email already has an account, it is made a platform admin and its
// password is left unchanged.
import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import { ACCOUNT_STATUS } from '../constants/roles.js'
import { User } from '../modules/users/user.model.js'
import { hashPassword } from '../utils/password.js'

const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
const fullName = (process.env.ADMIN_NAME || '').trim()
const phone = (process.env.ADMIN_PHONE || '').trim()
let password = process.env.ADMIN_PASSWORD || ''

function fail(message) {
  console.error(message)
  process.exit(1)
}

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Set ADMIN_EMAIL to the admin\'s email address.')
if (password && password.length < 10) fail('ADMIN_PASSWORD must be at least 10 characters.')

await connectDatabase(env.mongodbUri)
try {
  const existing = await User.findOne({ email })
  if (existing) {
    existing.isPlatformAdmin = true
    existing.accountStatus = ACCOUNT_STATUS.ACTIVE
    await existing.save()
    console.log(`${email} already had an account; it is now a platform admin (password unchanged).`)
  } else {
    if (!fullName || !phone) fail('For a new account, also set ADMIN_NAME and ADMIN_PHONE.')
    const generated = !password
    if (generated) password = crypto.randomBytes(12).toString('base64url')
    await User.create({
      fullName,
      email,
      phone,
      passwordHash: await hashPassword(password),
      accountStatus: ACCOUNT_STATUS.ACTIVE,
      isPlatformAdmin: true,
    })
    console.log(`Platform admin created: ${email}`)
    if (generated) {
      console.log(`Temporary password (shown once, change it after signing in): ${password}`)
    }
  }
} finally {
  await mongoose.disconnect()
}
