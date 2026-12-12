// Sets a new password for an existing user, e.g. a clinic owner who cannot
// sign in while password-reset emails are not configured.
// Usage: USER_EMAIL=... NEW_PASSWORD=... npm run set-password
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import { PushSubscription } from '../modules/push/push.model.js'
import { User } from '../modules/users/user.model.js'
import { hashPassword } from '../utils/password.js'

const email = (process.env.USER_EMAIL || '').trim().toLowerCase()
const password = process.env.NEW_PASSWORD || ''

function fail(message) {
  console.error(message)
  process.exit(1)
}

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Set USER_EMAIL to the account\'s email address.')
if (password.length < 10) fail('NEW_PASSWORD must be at least 10 characters.')

await connectDatabase(env.mongodbUri)
try {
  const user = await User.findOne({ email })
  if (!user) {
    const localPart = email.split('@')[0].replace(/[^a-z0-9]/g, '')
    const similar = localPart
      ? await User.find({ email: { $regex: localPart.slice(0, 4), $options: 'i' } }).limit(5)
      : []
    console.error(`No account found for ${email}.`)
    if (similar.length) {
      console.error(`Similar accounts: ${similar.map((item) => item.email).join(', ')}`)
    }
    process.exitCode = 1
  } else {
    user.passwordHash = await hashPassword(password)
    user.passwordChangedAt = new Date()
    user.endAllSessions()
    await user.save()
    await PushSubscription.deleteMany({ userId: user._id })
    console.log(`Password updated for ${email}.`)
  }
} finally {
  await mongoose.disconnect()
}
