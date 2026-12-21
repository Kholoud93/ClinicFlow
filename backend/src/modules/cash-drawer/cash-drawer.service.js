import { CLINIC_ROLE, MEMBERSHIP_STATUS, PAYMENT_METHODS } from '../../constants/roles.js'
import { clinicNow, clinicToday } from '../../utils/clinic-time.js'
import { Membership } from '../memberships/membership.model.js'
import { CreditEntry } from '../payments/credit.model.js'
import { Payment } from '../payments/payment.model.js'
import { CashClosing } from './cash-closing.model.js'
import { Clinic } from '../clinics/clinic.model.js'
import { withRecordLock } from '../../utils/record-lock.js'

const round = (value) => Math.round(value * 100) / 100
const name = (person) => (person ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() : '')

/** The real instant at which today started at the clinic. */
function startOfClinicToday(timezone, now = new Date()) {
  const offset = clinicNow(timezone, now).getTime() - now.getTime()
  return new Date(new Date(`${clinicToday(timezone, now)}T00:00:00.000Z`).getTime() - offset)
}

/** Where the open shift starts: the end of the last closing, or the start of today. */
async function shiftStart(clinic) {
  const last = await CashClosing.findOne({ clinicId: clinic._id }).sort({ to: -1 })
  return { from: last ? last.to : startOfClinicToday(clinic.timezone), last }
}

/**
 * Every movement of real money recorded in the window: invoice payments and
 * refunds, and deposits to or withdrawals from patients' balances. Paying an
 * invoice from a balance moves no money, so it is left out.
 */
async function movementsBetween(clinicId, from, to) {
  const window = { clinicId, createdAt: { $gte: from, $lt: to } }
  const [payments, credits] = await Promise.all([
    // Dollars are fetched too, but only ever added to the dollar totals below.
    Payment.find({ ...window, method: { $in: PAYMENT_METHODS } })
      .sort({ createdAt: 1 })
      .populate({ path: 'invoiceId', select: 'number patientId', populate: { path: 'patientId', select: 'firstName lastName' } }),
    CreditEntry.find(window).sort({ createdAt: 1 }).populate('patientId', 'firstName lastName'),
  ])
  const items = [
    ...payments.map((item) => ({
      id: item._id.toString(),
      kind: item.kind === 'refund' ? 'refund' : 'payment',
      amount: item.amount,
      method: item.method,
      patientName: name(item.invoiceId?.patientId),
      invoiceNumber: item.invoiceId?.number ?? null,
      currency: item.currency ?? 'EGP',
      at: item.createdAt,
    })),
    ...credits.map((item) => ({
      id: item._id.toString(),
      kind: item.kind,
      amount: item.amount,
      method: item.method,
      patientName: name(item.patientId),
      invoiceNumber: null,
      currency: 'EGP',
      at: item.createdAt,
    })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at))

  // Dollars are counted apart: the drawer's pounds never include them.
  const byMethod = Object.fromEntries(PAYMENT_METHODS.map((method) => [method, 0]))
  const byMethodUsd = Object.fromEntries(PAYMENT_METHODS.map((method) => [method, 0]))
  for (const item of items) {
    const sign = item.kind === 'refund' || item.kind === 'withdraw' ? -1 : 1
    const totals = item.currency === 'USD' ? byMethodUsd : byMethod
    totals[item.method] = round(totals[item.method] + sign * item.amount)
  }
  return { items, byMethod, byMethodUsd }
}

/** The clinic owner's phone, so the desk can send the closing to them on WhatsApp. */
async function ownerPhone(clinicId) {
  const owner = await Membership.findOne({ clinicId, role: CLINIC_ROLE.OWNER, status: MEMBERSHIP_STATUS.ACTIVE }).populate('userId', 'phone')
  return owner?.userId?.phone ?? ''
}

/** The open shift: what came in and went out since the last closing. */
export async function currentShift(clinic) {
  const to = new Date()
  const { from, last } = await shiftStart(clinic)
  const [{ items, byMethod, byMethodUsd }, phone] = await Promise.all([movementsBetween(clinic._id, from, to), ownerPhone(clinic._id)])
  return {
    from,
    to,
    expectedCash: byMethod.cash,
    byMethod,
    byMethodUsd,
    movements: items,
    lastClosing: last ? last.toSafeObject() : null,
    ownerPhone: phone,
  }
}

/** Closes the open shift with the cash counted in the drawer. */
export function closeShift(clinic, user, input) {
  // One closing at a time per clinic, so a double click never counts a shift twice.
  return withRecordLock(
    Clinic,
    { _id: clinic._id },
    'drawerLockUntil',
    { busy: 'The drawer is being closed; try again', missing: 'Clinic not found' },
    () => closeShiftNow(clinic, user, input),
  )
}

// A payment is stamped (createdAt) when it is built and written a moment later. The
// closing waits this long after its end before counting, so a payment stamped before the
// end but still being written is counted here; the next shift starts at the end, so it
// would otherwise be counted in neither.
const SETTLE_MS = 2_000
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function closeShiftNow(clinic, user, { countedCash, notes = '' }) {
  const to = new Date()
  const { from } = await shiftStart(clinic)
  await sleep(SETTLE_MS)
  const { items, byMethod, byMethodUsd } = await movementsBetween(clinic._id, from, to)
  const closing = await CashClosing.create({
    clinicId: clinic._id,
    closedBy: user._id,
    closedByName: user.fullName ?? '',
    from,
    to,
    expectedCash: byMethod.cash,
    countedCash,
    difference: round(countedCash - byMethod.cash),
    byMethod,
    byMethodUsd,
    movements: items.length,
    notes,
  })
  return closing.toSafeObject()
}

export async function listClosings(clinicId, { limit = 30 } = {}) {
  const items = await CashClosing.find({ clinicId }).sort({ to: -1 }).limit(limit)
  return items.map((item) => item.toSafeObject())
}
