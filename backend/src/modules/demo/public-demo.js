import mongoose from 'mongoose'
import { ApiError } from '../../utils/api-error.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Membership } from '../memberships/membership.model.js'
import { User } from '../users/user.model.js'
import { DemoVisit } from './demo-visit.model.js'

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

export const isPublicDemoEmail = (email) => DEMO_EMAILS.includes(String(email ?? '').trim().toLowerCase())
export const isPublicDemoClinic = (clinic) => clinic?.isPublicDemo === true
const isDemoSlug = (slug) => String(slug ?? '').trim().toLowerCase() === PUBLIC_DEMO.slug

/** The demo builder creating the demo clinic itself (the only way a clinic gets the demo mark). */
export const isPublicDemoBuild = (req) => Boolean(req.app.locals.demoBuilder) && isDemoSlug(req.body?.slug)

/**
 * The demo's name and emails belong to the demo alone: no one else may sign up,
 * open a clinic, or add staff with them, or rebuilding the demo would touch them.
 */
export function reserveDemoNames(req, _res, next) {
  if (req.app.locals.demoBuilder) return next()
  const body = req.body ?? {}
  if (isDemoSlug(body.slug) || isPublicDemoEmail(body.email) || isPublicDemoEmail(body.owner?.email)) {
    return next(new ApiError(409, 'This name is reserved for the demo'))
  }
  return next()
}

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

let running = false
/** One change at a time: a second request is refused while one is running, never handed its result. */
async function exclusive(task) {
  if (running) throw new ApiError(409, 'The demo is being changed. Try again in a minute')
  running = true
  try {
    return await task()
  } finally {
    running = false
  }
}

/**
 * A demo built before clinics carried the demo mark is found by its name and
 * marked, but only when its owner is the demo's own owner account, so a real
 * clinic that happens to have the name is never taken for it.
 */
export async function markLegacyPublicDemo() {
  const clinic = await Clinic.findOne({ slug: PUBLIC_DEMO.slug, isPublicDemo: { $ne: true } }).select('_id')
  if (!clinic) return false
  const owner = await User.findOne({ email: PUBLIC_DEMO.accounts[0].email }).select('_id')
  if (!owner || !(await Membership.exists({ clinicId: clinic._id, userId: owner._id, role: 'owner' }))) return false
  await Clinic.updateOne({ _id: clinic._id }, { $set: { isPublicDemo: true } })
  return true
}

/** The sign-ins the login page offers, or none while the demo isn't built. */
export async function publicDemoAccounts() {
  if (!(await Clinic.exists({ isPublicDemo: true }))) return { accounts: [], password: null }
  return { accounts: PUBLIC_DEMO.accounts, password: PUBLIC_DEMO.password }
}

/** Deletes the demo clinic, everything in it, and its own accounts. */
async function removeDemo() {
  // Found by its mark, never by name, so a real clinic can never be swept.
  for (const clinic of await Clinic.find({ isPublicDemo: true }).select('_id')) {
    // Sign everyone out of it first, so no visitor writes into a collection already swept.
    await Membership.deleteMany({ clinicId: clinic._id })
    // Every clinic record carries clinicId, so one sweep over the collections clears it all.
    const collections = await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray()
    for (const { name } of collections) {
      if (name.startsWith('system.')) continue
      await mongoose.connection.db.collection(name).deleteMany({ clinicId: clinic._id })
    }
    // Last, so a sweep cut short is finished by the next one.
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
    await markLegacyPublicDemo()
    // Checked before anything is removed, so a refused rebuild leaves the demo as it was.
    const demoClinicIds = (await Clinic.find({ isPublicDemo: true }).select('_id')).map((clinic) => clinic._id)
    const users = await User.find({ email: { $in: DEMO_EMAILS } }).select('_id')
    if (await Membership.exists({ userId: { $in: users.map((user) => user._id) }, clinicId: { $nin: demoClinicIds } })) {
      throw new ApiError(409, 'A demo email is used by an account at another clinic')
    }
    await removeDemo()
    if (await User.exists({ email: { $in: DEMO_EMAILS } })) {
      throw new ApiError(409, 'A demo email is used by an account at another clinic')
    }
    // A private copy of the API on a local port, so the build never counts against visitors' limits.
    const [{ createApp }, { createDemo }] = await Promise.all([import('../../app.js'), import('../../scripts/create-demo.js')])
    const server = createApp({ demoBuilder: true }).listen(0, '127.0.0.1')
    try {
      await new Promise((resolve, reject) => {
        server.once('listening', resolve)
        server.once('error', reject)
      })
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
      // Never leave half a demo behind, and report why the build failed, not the cleanup.
      await removeDemo().catch((cleanupError) => console.error('Public demo cleanup failed', cleanupError))
      throw error
    } finally {
      if (server.listening) await new Promise((resolve) => server.close(resolve))
    }
    return publicDemoAccounts()
  })
}

export function deletePublicDemo() {
  return exclusive(async () => {
    await markLegacyPublicDemo()
    await removeDemo()
    return publicDemoAccounts()
  })
}

/** The day a moment falls on in Cairo, e.g. 2026-12-09. */
const cairoDay = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(date)

/** Counts a sign-in to a public demo account. A failure here never blocks the sign-in. */
export async function countDemoVisit(email) {
  const account = PUBLIC_DEMO.accounts.find((item) => item.email === String(email ?? '').trim().toLowerCase())
  if (!account) return
  const now = new Date()
  try {
    await DemoVisit.updateOne(
      { day: cairoDay(now) },
      { $inc: { count: 1, [`roles.${account.role}`]: 1 }, $set: { lastAt: now } },
      { upsert: true },
    )
  } catch {
    // Counting is a nice-to-have.
  }
}

/** Demo sign-ins today and over the last 7 and 30 days, for the platform overview. */
export async function demoVisitStats() {
  const now = Date.now()
  const since = (days) => cairoDay(new Date(now - (days - 1) * 86400000))
  const rows = await DemoVisit.find({ day: { $gte: since(30) } }).lean()
  const total = (days) => rows.filter((row) => row.day >= since(days)).reduce((sum, row) => sum + row.count, 0)
  const roles = {}
  for (const row of rows) {
    for (const [role, count] of Object.entries(row.roles ?? {})) roles[role] = (roles[role] ?? 0) + count
  }
  const last = await DemoVisit.findOne({ lastAt: { $ne: null } }).sort({ lastAt: -1 }).lean()
  return { today: total(1), week: total(7), month: total(30), roles, lastAt: last?.lastAt ?? null }
}
