import mongoose from 'mongoose'
import { ApiError } from '../../utils/api-error.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Membership } from '../memberships/membership.model.js'
import { User } from '../users/user.model.js'

/**
 * The public demo: a made-up clinic anyone can sign in to from the login page,
 * to try Eyadix before subscribing. Its password is shown on that page, so its
 * accounts can't change their sign-in or security settings, its staff and
 * clinic settings are read-only, and it sends no email.
 *
 * It is separate from the private demo clinics used in sales meetings.
 */
export const PUBLIC_DEMO = {
  slug: 'eyadix-try',
  password: 'eyadix-demo',
  accounts: [
    { role: 'owner', email: 'try-owner@eyadix.app' },
    { role: 'doctor', email: 'try-doctor@eyadix.app' },
    { role: 'receptionist', email: 'try-reception@eyadix.app' },
  ],
}

const DEMO_EMAILS = PUBLIC_DEMO.accounts.map((item) => item.email)

export const isPublicDemoEmail = (email) => DEMO_EMAILS.includes(String(email ?? '').toLowerCase())
export const isPublicDemoClinic = (clinic) => clinic?.slug === PUBLIC_DEMO.slug

/** Refuses account changes for the shared demo sign-ins. */
export function keepDemoAccount(req, _res, next) {
  if (isPublicDemoEmail(req.user?.email) && !req.app.locals.demoBuilder) {
    return next(new ApiError(403, 'The demo account keeps its sign-in settings'))
  }
  return next()
}

/** Refuses changes that would lock others out of the demo or reach real people. */
export function keepDemoClinic(req, _res, next) {
  if (isPublicDemoClinic(req.clinic) && !req.app.locals.demoBuilder) {
    return next(new ApiError(403, 'This is not available in the demo clinic'))
  }
  return next()
}

let running = null
/** One change at a time: a second click waits for the first instead of building twice. */
function exclusive(task) {
  if (!running) running = task().finally(() => { running = null })
  return running
}

/** The sign-ins the login page offers, or none while the demo isn't built. */
export async function publicDemoAccounts() {
  if (!(await Clinic.exists({ slug: PUBLIC_DEMO.slug }))) return { accounts: [], password: null }
  return { accounts: PUBLIC_DEMO.accounts, password: PUBLIC_DEMO.password }
}

/** Deletes the demo clinic, everything in it, and its own accounts. */
async function removeDemo() {
  const clinic = await Clinic.findOne({ slug: PUBLIC_DEMO.slug }).select('_id')
  if (clinic) {
    // Every clinic record carries clinicId, so one sweep over the collections clears it all.
    const collections = await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray()
    for (const { name } of collections) {
      if (name.startsWith('system.')) continue
      await mongoose.connection.db.collection(name).deleteMany({ clinicId: clinic._id })
    }
    await Clinic.deleteOne({ _id: clinic._id })
  }
  // Demo accounts belong to the demo only; never remove one that works at a real clinic.
  const users = await User.find({ email: { $in: DEMO_EMAILS } }).select('_id')
  for (const user of users) {
    if (!(await Membership.exists({ userId: user._id }))) await User.deleteOne({ _id: user._id })
  }
}

/** Builds the demo clinic afresh, dated from today, through the API like a real sign-up. */
export function rebuildPublicDemo() {
  return exclusive(async () => {
    await removeDemo()
    if (await User.exists({ email: { $in: DEMO_EMAILS } })) {
      throw new ApiError(409, 'A demo email is used by an account at another clinic')
    }
    // A private copy of the API on a local port, so the build never counts against visitors' limits.
    const [{ createApp }, { createDemo }] = await Promise.all([import('../../app.js'), import('../../scripts/create-demo.js')])
    const server = createApp({ demoBuilder: true }).listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    try {
      const [owner, doctor, reception] = PUBLIC_DEMO.accounts
      await createDemo({
        variant: 'public',
        api: `http://127.0.0.1:${server.address().port}/api/v1`,
        email: owner.email,
        doctorEmail: doctor.email,
        receptionEmail: reception.email,
        password: PUBLIC_DEMO.password,
        slug: PUBLIC_DEMO.slug,
      })
    } catch (error) {
      // Never leave half a demo behind.
      await removeDemo()
      throw error
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
    return publicDemoAccounts()
  })
}

export function deletePublicDemo() {
  return exclusive(async () => {
    await removeDemo()
    return publicDemoAccounts()
  })
}
