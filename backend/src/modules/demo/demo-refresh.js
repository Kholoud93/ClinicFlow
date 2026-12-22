import mongoose from 'mongoose'
import { CLINIC_ROLE, MEMBERSHIP_STATUS } from '../../constants/roles.js'
import { signAccessToken } from '../../utils/tokens.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Membership } from '../memberships/membership.model.js'
import { User } from '../users/user.model.js'

/**
 * Keeps the private sales demos looking like a clinic at work today. Once a day,
 * for each clinic below only:
 * - visits left open on past days are closed: most completed, billed on the visit
 *   day and paid by card or transfer (never cash), a few marked as no-shows;
 * - the day's cash drawer is closed with what it expected, like a desk closing up;
 * - the coming two weeks get visits where a doctor has fewer than a few, for the
 *   patients each doctor already sees, leaving patients due for a follow-up unbooked
 *   so that list keeps something to show.
 * It works through the API (a private copy, signed in as the clinic's owner), so
 * every rule a person meets applies to it too.
 */
export const DEMO_REFRESH_SLUGS = ['eyadix-demo', 'eyadix-clinics']

const HORIZON_DAYS = 14
// Days just past with no visits at all (the server was off, or the demo is new) get a few finished ones.
const BACKFILL_DAYS = 7
const OPEN = ['pending', 'confirmed', 'arrived', 'in-session']
const NON_CASH = ['card', 'instapay', 'card', 'transfer', 'wallet']
// Visits per doctor: a past day, today, the next three days, then the rest of the two weeks.
const targetFor = (offset) => (offset < 0 ? 2 : offset === 0 ? 3 : offset <= 3 ? 2 : 1)

const DemoRefresh = mongoose.models.DemoRefresh ?? mongoose.model('DemoRefresh', new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    day: { type: String, default: '' },
    summary: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
))

/** The day (YYYY-MM-DD) and hour a moment falls on in a time zone. */
export function zonedDay(timezone, date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone || 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((part) => [part.type, part.value]))
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) }
}

export function addDays(day, count) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

function client(base, token, clinicId) {
  return async (method, path, body) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'X-Clinic-Id': clinicId, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    const json = await response.json().catch(() => ({}))
    return { status: response.status, data: json.data, message: json.message }
  }
}

async function listAll(api, path) {
  const all = []
  for (let page = 1; page <= 50; page += 1) {
    const { data } = await api('GET', `${path}${path.includes('?') ? '&' : '?'}limit=100&page=${page}`)
    const items = Array.isArray(data) ? data : data?.items ?? []
    all.push(...items)
    if (items.length < 100) break
  }
  return all
}

/** Brings one demo clinic up to `today`. Returns what it did. */
export async function refreshDemoClinic({ base, clinic, owner, today }) {
  const api = client(base, signAccessToken(owner), clinic._id.toString())
  const summary = { completed: 0, noShows: 0, invoices: 0, booked: 0, drawerClosed: false, errors: [] }
  const note = (what, result) => summary.errors.length < 20 && summary.errors.push(`${what}: ${result.status} ${result.message ?? ''}`.trim())

  const [appointments, services, doctors, patients] = await Promise.all([
    listAll(api, '/appointments'),
    listAll(api, '/services'),
    listAll(api, '/doctors'),
    listAll(api, '/patients'),
  ])
  const serviceById = new Map(services.map((service) => [service.id, service]))

  // A finished visit is billed on its own day and paid by card, transfer or wallet (never into the drawer).
  let billed = 0
  const bill = async (visit, service) => {
    // A laser visit is billed for the pulses it used; a typical session's worth.
    const price = service.pricePerPulse > 0 ? Math.round(service.pricePerPulse * 400) : service.price
    if (!(price > 0)) return
    const invoice = await api('POST', '/invoices', {
      patientId: visit.patientId,
      appointmentId: visit.id,
      issuedOn: visit.date,
      dueOn: visit.date,
      items: [{ description: `${service.name} · ${visit.date}`, quantity: 1, unitPrice: price }],
    })
    if (invoice.status !== 201) {
      // 409: the visit was already billed.
      if (invoice.status !== 409) note('invoice', invoice)
      return
    }
    summary.invoices += 1
    billed += 1
    const paid = await api('POST', '/payments', { invoiceId: invoice.data?.id, amount: invoice.data?.total ?? price, method: NON_CASH[billed % NON_CASH.length], paidOn: visit.date })
    if (paid.status >= 300) note('payment', paid)
  }

  // 1. Past visits still open.
  const stale = appointments
    .filter((item) => item.date < today && OPEN.includes(item.status))
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
  for (const [index, visit] of stale.entries()) {
    const service = serviceById.get(visit.serviceId)
    if (!service || index % 8 === 3) {
      const result = await api('PATCH', `/appointments/${visit.id}/status`, { status: 'no-show' })
      if (result.status === 200) summary.noShows += 1
      else note('no-show', result)
      continue
    }
    let result = await api('PATCH', `/appointments/${visit.id}/status`, { status: 'completed' })
    // Some clinics walk a visit through each step; take the steps it still needs.
    for (const status of ['arrived', 'in-session', 'completed']) {
      if (result.status === 200) break
      result = await api('PATCH', `/appointments/${visit.id}/status`, { status })
    }
    if (result.status !== 200) {
      note('complete', result)
      continue
    }
    summary.completed += 1
    await bill(visit, service)
  }

  // 2. The week just past (only days left empty) and the coming two weeks.
  const followUps = await api('GET', '/appointments/follow-ups')
  const due = new Set((Array.isArray(followUps.data) ? followUps.data : followUps.data?.items ?? []).map((item) => item.patientId))
  const live = new Set(patients.filter((patient) => !patient.deleted && patient.status !== 'inactive').map((patient) => patient.id))
  const usual = new Map()
  for (const visit of appointments) {
    const service = serviceById.get(visit.serviceId)
    if (!service || !service.active || service.pricePerPulse > 0 || service.currency === 'USD') continue
    const entry = usual.get(visit.doctorId) ?? { services: new Set(), patients: new Set() }
    entry.services.add(service.id)
    if (live.has(visit.patientId) && !due.has(visit.patientId)) entry.patients.add(visit.patientId)
    usual.set(visit.doctorId, entry)
  }
  const booked = appointments.filter((item) => item.date >= addDays(today, -BACKFILL_DAYS) && item.status !== 'cancelled')
  const turn = new Map()
  for (let offset = -BACKFILL_DAYS; offset < HORIZON_DAYS; offset += 1) {
    const date = addDays(today, offset)
    const busy = new Set(booked.filter((item) => item.date === date).map((item) => item.patientId))
    // A past day is filled only when the whole clinic had nothing that day.
    if (offset < 0 && busy.size) continue
    for (const doctor of doctors.filter((item) => item.status === 'active' && !item.deleted)) {
      const entry = usual.get(doctor.id)
      if (!entry?.services.size || !entry.patients.size) continue
      const services = [...entry.services]
      const people = [...entry.patients]
      let have = booked.filter((item) => item.date === date && item.doctorId === doctor.id).length
      for (let tries = 0; have < targetFor(offset) && tries < 4; tries += 1) {
        const step = turn.get(doctor.id) ?? 0
        turn.set(doctor.id, step + 1)
        // offset is negative on a past day: wrap it into the list.
        const service = serviceById.get(services[(((offset + step) % services.length) + services.length) % services.length])
        const patientId = people.find((id, index) => index >= step % people.length && !busy.has(id)) ?? people.find((id) => !busy.has(id))
        if (!patientId) break
        const slots = await api('GET', `/appointments/availability?doctorId=${doctor.id}&date=${date}&serviceId=${service.id}`)
        const open = (Array.isArray(slots.data) ? slots.data : slots.data?.slots ?? []).filter((slot) => slot.available !== false)
        if (!open.length) break
        const slot = open[Math.floor(((have + 1) * open.length) / (targetFor(offset) + 1))] ?? open[0]
        const result = await api('POST', '/appointments', {
          patientId,
          doctorId: doctor.id,
          specialtyId: service.specialtyId,
          serviceId: service.id,
          date,
          startTime: slot.time,
          status: offset < 0 ? 'completed' : offset < 3 ? 'confirmed' : 'pending',
          source: 'reception',
        })
        if (result.status !== 201 || !result.data?.id) {
          note('book', result)
          continue
        }
        have += 1
        busy.add(patientId)
        booked.push(result.data)
        if (offset < 0) {
          summary.completed += 1
          await bill(result.data, service)
        } else {
          summary.booked += 1
        }
      }
    }
  }

  // 3. The day's drawer, closed with what it expected (the non-cash payments above land in it).
  const shift = await api('GET', '/cash-drawer/current')
  if (shift.status === 200 && shift.data?.movements?.length) {
    const closed = await api('POST', '/cash-drawer/close', { countedCash: shift.data.expectedCash ?? 0, notes: 'تقفيل آخر اليوم' })
    if (closed.status === 201) summary.drawerClosed = true
    else note('drawer', closed)
  }
  return summary
}

/**
 * Refreshes each demo clinic once per day (its own calendar). `force` runs even if
 * today was done; `today` stands in for the clinic's date (tests).
 */
export async function refreshDemoClinics({ force = false, today = null, minHour = 0 } = {}) {
  const clinics = await Clinic.find({ slug: { $in: DEMO_REFRESH_SLUGS } })
  const results = {}
  if (!clinics.length) return results
  const { createApp } = await import('../../app.js')
  const server = createApp().listen(0, '127.0.0.1')
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })
    const base = `http://127.0.0.1:${server.address().port}/api/v1`
    for (const clinic of clinics) {
      const now = zonedDay(clinic.timezone)
      const day = today ?? now.day
      if (!today && now.hour < minHour) continue
      // Claims the day first, so two servers never refresh the same clinic twice.
      if (!force) {
        const claimed = await DemoRefresh.findOneAndUpdate(
          { slug: clinic.slug, day: { $ne: day } },
          { $set: { day } },
        ).catch(() => null) ?? await DemoRefresh.create({ slug: clinic.slug, day }).catch(() => null)
        if (!claimed) continue
      }
      const membership = await Membership.findOne({ clinicId: clinic._id, role: CLINIC_ROLE.OWNER, status: MEMBERSHIP_STATUS.ACTIVE })
      const owner = membership ? await User.findById(membership.userId) : null
      if (!owner) continue
      try {
        results[clinic.slug] = await refreshDemoClinic({ base, clinic, owner, today: day })
        await DemoRefresh.updateOne({ slug: clinic.slug }, { $set: { day, summary: results[clinic.slug] } }, { upsert: true })
      } catch (error) {
        results[clinic.slug] = { error: error.message }
        console.error(`[demo-refresh] ${clinic.slug}`, error.message)
      }
    }
  } finally {
    if (server.listening) await new Promise((resolve) => server.close(resolve))
  }
  return results
}

/** Checks every hour; each demo is refreshed once a day, from 3 AM its time. */
export function startDemoRefreshScheduler(intervalMinutes = 60) {
  const run = () => {
    refreshDemoClinics({ minHour: 3 }).catch((error) => console.error('[demo-refresh]', error.message))
  }
  run()
  const timer = setInterval(run, intervalMinutes * 60_000)
  timer.unref()
  return timer
}
