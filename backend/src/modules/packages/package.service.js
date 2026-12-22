import { DEPARTMENT } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { assertClinicDepartment } from '../clinics/clinic-type.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { createInvoice, dropInvoiceAndPayments } from '../invoices/invoice.service.js'
import { Invoice } from '../invoices/invoice.model.js'
import { withPatientLock } from '../payments/patient-lock.js'
import { Payment } from '../payments/payment.model.js'
import { Patient } from '../patients/patient.model.js'
import { Service } from '../services/service.model.js'
import { clinicToday } from '../../utils/clinic-time.js'
import { Clinic } from '../clinics/clinic.model.js'
import { ENROLLMENT_STATUS, PACKAGE_UNIT, PatientPackage, SessionPackage } from './package.model.js'

/** Today in the clinic's own time zone: a package expires at the clinic's midnight, not UTC's. */
async function clinicDate(clinicId) {
  const clinic = await Clinic.findById(clinicId).select('timezone')
  return clinicToday(clinic?.timezone || 'Africa/Cairo')
}

/** The same day `months` later; a day the month doesn't have becomes its last (31 Jan + 1 = 28/29 Feb). */
export function addMonths(iso, months) {
  const [year, month, day] = iso.split('-').map(Number)
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last))).toISOString().slice(0, 10)
}

// A package in months also keeps a length in days (about 30 a month) for older screens.
function withValidity(input) {
  if (!input.validityMonths) return input
  return { ...input, validityDays: input.validityMonths * 30 }
}

function addDays(iso, days) {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const isPulses = (item) => item?.unit === PACKAGE_UNIT.PULSES

function usedUp(enrollment) {
  return isPulses(enrollment)
    ? enrollment.pulsesUsed >= enrollment.pulsesTotal
    : enrollment.sessionsUsed >= enrollment.sessionsTotal
}

function refreshStatus(enrollment, today) {
  if (enrollment.status === ENROLLMENT_STATUS.CANCELLED) return false
  let next = ENROLLMENT_STATUS.ACTIVE
  if (usedUp(enrollment)) next = ENROLLMENT_STATUS.COMPLETED
  else if (enrollment.expiresOn < today) next = ENROLLMENT_STATUS.EXPIRED
  if (enrollment.status === next) return false
  enrollment.status = next
  return true
}

async function assertClinicServices(clinicId, serviceIds) {
  if (!serviceIds?.length) return
  const found = await Service.countDocuments({ clinicId, _id: { $in: serviceIds } })
  if (found !== serviceIds.length) throw new ApiError(400, 'A service does not belong to this clinic')
}

/**
 * Whether a finished visit can draw a session from this package: a package tied
 * to services covers visits of those services; one without services covers
 * therapy sessions (how mental-health clinics have always used packages).
 */
export function packageCovers(pack, visit) {
  if (!pack) return false
  if (pack.serviceIds?.length) {
    return Boolean(visit.serviceId) && pack.serviceIds.some((id) => id.toString() === visit.serviceId.toString())
  }
  // A pulse package with no services listed covers any pulse-charged visit of its department.
  if (isPulses(pack)) return pack.department === visit.department
  return pack.department === DEPARTMENT.THERAPY && visit.department === DEPARTMENT.THERAPY
}

async function saveRefreshed(items, today) {
  await Promise.all(items.filter((item) => refreshStatus(item, today)).map((item) => item.save()))
}

/** A pulse package needs its pulse count, a session package its session count. */
function assertPackageSize(pack) {
  if (isPulses(pack) ? !(pack.pulseCount >= 1) : !(pack.sessionCount >= 1)) {
    throw new ApiError(400, isPulses(pack) ? 'Set the number of pulses' : 'Set the number of sessions')
  }
}

export async function createPackage(clinicId, input) {
  await assertClinicDepartment(clinicId, input.department)
  await assertClinicServices(clinicId, input.serviceIds)
  const unit = input.unit ?? PACKAGE_UNIT.SESSIONS
  const created = await SessionPackage.create({
    clinicId,
    department: input.department,
    name: input.name,
    description: input.description || '',
    unit,
    sessionCount: unit === PACKAGE_UNIT.PULSES ? 0 : input.sessionCount,
    pulseCount: unit === PACKAGE_UNIT.PULSES ? input.pulseCount : 0,
    price: input.price,
    validityDays: withValidity(input).validityDays,
    validityMonths: input.validityMonths ?? null,
    serviceIds: input.serviceIds ?? [],
    active: input.active ?? true,
  })
  return created.toSafeObject()
}

export async function listPackages(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.department) filter.department = query.department
  const [items, total] = await Promise.all([
    SessionPackage.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
    SessionPackage.countDocuments(filter),
  ])
  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

export async function updatePackage(clinicId, packageId, input) {
  const current = await SessionPackage.findOne({ _id: packageId, clinicId })
  if (!current) throw new ApiError(404, 'Package not found')
  if (input.department) await assertClinicDepartment(clinicId, input.department)
  await assertClinicServices(clinicId, input.serviceIds)
  // Sold packages keep what they hold; the patients' balances are counted in it.
  if (input.unit && input.unit !== (current.unit ?? PACKAGE_UNIT.SESSIONS) && (await PatientPackage.exists({ clinicId, packageId: current._id }))) {
    throw new ApiError(409, 'This package is already sold; make a new package to count it differently')
  }
  Object.assign(current, withValidity(input))
  // A length given in days alone replaces one in months.
  if (input.validityDays && !input.validityMonths) current.validityMonths = null
  assertPackageSize(current)
  await current.save()
  return current.toSafeObject()
}

export async function createEnrollment(clinicId, input) {
  const [pack, patient] = await Promise.all([
    SessionPackage.findOne({ _id: input.packageId, clinicId }),
    Patient.findOne({ _id: input.patientId, clinicId }),
  ])
  if (!pack || !pack.active) throw new ApiError(400, 'Package is not available')
  if (!patient) throw new ApiError(400, 'Patient does not belong to this clinic')
  const enrollment = await PatientPackage.create({
    clinicId,
    packageId: pack._id,
    patientId: patient._id,
    purchasedOn: input.purchasedOn,
    expiresOn: pack.validityMonths ? addMonths(input.purchasedOn, pack.validityMonths) : addDays(input.purchasedOn, pack.validityDays),
    unit: pack.unit ?? PACKAGE_UNIT.SESSIONS,
    sessionsTotal: isPulses(pack) ? 0 : pack.sessionCount,
    sessionsUsed: 0,
    pulsesTotal: isPulses(pack) ? pack.pulseCount : 0,
    pulsesUsed: 0,
    status: ENROLLMENT_STATUS.ACTIVE,
  })
  try {
    const invoice = await createInvoice(clinicId, {
      patientId: patient._id.toString(),
      issuedOn: input.purchasedOn,
      dueOn: input.purchasedOn,
      status: 'open',
      items: [{ description: pack.name, quantity: 1, unitPrice: pack.price }],
    })
    enrollment.invoiceId = invoice.id
  } catch (error) {
    await PatientPackage.deleteOne({ _id: enrollment._id, clinicId })
    throw error
  }
  refreshStatus(enrollment, await clinicDate(clinicId))
  await enrollment.save()
  return enrollment.toSafeObject()
}

/** The patient's soonest-expiring active package that covers this visit (see `packageCovers`). */
export async function findActiveEnrollment(clinicId, patientId, visit) {
  const enrollments = await PatientPackage.find({
    clinicId,
    patientId,
    unit: { $ne: PACKAGE_UNIT.PULSES },
    status: ENROLLMENT_STATUS.ACTIVE,
    expiresOn: { $gte: await clinicDate(clinicId) },
    $expr: { $lt: ['$sessionsUsed', '$sessionsTotal'] },
  }).sort({ expiresOn: 1 })
  for (const enrollment of enrollments) {
    const pack = await SessionPackage.findOne({ _id: enrollment.packageId, clinicId })
    if (packageCovers(pack, visit)) return enrollment
  }
  return null
}

/**
 * Takes a visit's pulses from the patient's pulse packages that cover it, the
 * soonest-expiring first. Returns what each package gave; whatever is left over
 * is billed on the visit at the service's price per pulse.
 */
export async function drawPulses(clinicId, patientId, visit, pulses, { sameAs = [] } = {}) {
  const today = await clinicDate(clinicId)
  // A correction draws from the packages the visit already used first, even if
  // they have expired since (the session happened while they were valid), but
  // from one no longer valid only up to what the visit had taken from it.
  const earlierAmount = new Map()
  for (const draw of sameAs) earlierAmount.set(String(draw.enrollmentId), (earlierAmount.get(String(draw.enrollmentId)) ?? 0) + draw.pulses)
  const earlier = [...earlierAmount.keys()]
  const found = await PatientPackage.find({
    clinicId,
    patientId,
    unit: PACKAGE_UNIT.PULSES,
    $expr: { $lt: ['$pulsesUsed', '$pulsesTotal'] },
    $or: [
      { status: ENROLLMENT_STATUS.ACTIVE, expiresOn: { $gte: today } },
      { _id: { $in: earlier }, status: { $ne: ENROLLMENT_STATUS.CANCELLED } },
    ],
  }).sort({ expiresOn: 1, purchasedOn: 1 })
  const enrollments = [
    ...found.filter((item) => earlier.includes(item._id.toString())),
    ...found.filter((item) => !earlier.includes(item._id.toString())),
  ]
  const draws = []
  let needed = pulses
  for (const enrollment of enrollments) {
    if (needed <= 0) break
    const pack = await SessionPackage.findOne({ _id: enrollment.packageId, clinicId })
    if (!packageCovers(pack, visit)) continue
    const valid = enrollment.status === ENROLLMENT_STATUS.ACTIVE && enrollment.expiresOn >= today
    const cap = valid ? Infinity : earlierAmount.get(enrollment._id.toString()) ?? 0
    const take = Math.min(needed, enrollment.pulsesTotal - enrollment.pulsesUsed, cap)
    if (take <= 0) continue
    // Only if the pulses are still there: another visit may have just used them.
    const updated = await PatientPackage.findOneAndUpdate(
      { _id: enrollment._id, clinicId, status: { $ne: ENROLLMENT_STATUS.CANCELLED }, $expr: { $lte: [{ $add: ['$pulsesUsed', take] }, '$pulsesTotal'] } },
      { $inc: { pulsesUsed: take } },
      { new: true },
    )
    if (!updated) continue
    if (refreshStatus(updated, today)) await updated.save()
    draws.push({ enrollmentId: updated._id, pulses: take })
    needed -= take
  }
  return draws
}

/** Gives a visit's pulses back to the packages they came from; returns the draws actually given back. */
export async function restorePulses(clinicId, draws = []) {
  const returned = []
  if (!draws.length) return returned
  const today = await clinicDate(clinicId)
  for (const draw of draws) {
    const updated = await PatientPackage.findOneAndUpdate(
      { _id: draw.enrollmentId, clinicId, pulsesUsed: { $gte: draw.pulses } },
      { $inc: { pulsesUsed: -draw.pulses } },
      { new: true },
    )
    if (!updated) continue
    returned.push(draw)
    if (refreshStatus(updated, today)) await updated.save()
  }
  return returned
}

/**
 * Takes back pulses that were given back too soon (a save that failed
 * afterwards), never past what the package holds.
 */
export async function retakePulses(clinicId, draws = []) {
  if (!draws.length) return
  const today = await clinicDate(clinicId)
  for (const draw of draws) {
    const updated = await PatientPackage.findOneAndUpdate(
      { _id: draw.enrollmentId, clinicId, $expr: { $lte: [{ $add: ['$pulsesUsed', draw.pulses] }, '$pulsesTotal'] } },
      { $inc: { pulsesUsed: draw.pulses } },
      { new: true },
    )
    if (!updated) {
      console.error('Could not take back pulses for package', String(draw.enrollmentId), draw.pulses)
      continue
    }
    if (refreshStatus(updated, today)) await updated.save()
  }
}

export async function restoreEnrollment(clinicId, enrollmentId) {
  // One atomic step, so a session drawn by another visit at the same moment isn't overwritten.
  const enrollment = await PatientPackage.findOneAndUpdate(
    { _id: enrollmentId, clinicId, status: { $ne: ENROLLMENT_STATUS.CANCELLED }, sessionsUsed: { $gt: 0 } },
    { $inc: { sessionsUsed: -1 } },
    { returnDocument: 'after' },
  )
  if (!enrollment) {
    const unchanged = await PatientPackage.findOne({ _id: enrollmentId, clinicId })
    return unchanged ? unchanged.toSafeObject() : null
  }
  if (refreshStatus(enrollment, await clinicDate(clinicId))) await enrollment.save()
  return enrollment.toSafeObject()
}

export async function listEnrollments(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.patientId) filter.patientId = query.patientId
  if (query.status) filter.status = query.status
  const [items, total] = await Promise.all([
    PatientPackage.find(filter).sort({ purchasedOn: -1 }).skip(skip).limit(limit),
    PatientPackage.countDocuments(filter),
  ])
  await saveRefreshed(items, await clinicDate(clinicId))
  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

export async function consumeEnrollment(clinicId, enrollmentId, patientId, department) {
  const enrollment = await PatientPackage.findOne({ _id: enrollmentId, clinicId, patientId })
  if (!enrollment) throw new ApiError(400, 'Package does not belong to this patient')
  if (isPulses(enrollment)) throw new ApiError(400, 'This package is counted in pulses; record the pulses on the visit')
  const today = await clinicDate(clinicId)
  refreshStatus(enrollment, today)
  if (enrollment.status !== ENROLLMENT_STATUS.ACTIVE) {
    await enrollment.save()
    throw new ApiError(400, 'This package has no sessions left')
  }
  if (department) {
    const pack = await SessionPackage.findOne({ _id: enrollment.packageId, clinicId })
    if (!pack || pack.department !== department) {
      throw new ApiError(400, 'This package cannot be used for this session')
    }
  }
  const updated = await PatientPackage.findOneAndUpdate(
    {
      _id: enrollment._id,
      clinicId,
      patientId,
      status: ENROLLMENT_STATUS.ACTIVE,
      expiresOn: { $gte: today },
      $expr: { $lt: ['$sessionsUsed', '$sessionsTotal'] },
    },
    { $inc: { sessionsUsed: 1 } },
    { new: true },
  )
  if (!updated) throw new ApiError(400, 'This package has no sessions left')
  if (updated.sessionsUsed >= updated.sessionsTotal) {
    updated.status = ENROLLMENT_STATUS.COMPLETED
    await updated.save()
  }
  return updated.toSafeObject()
}

export async function deletePackage(clinicId, packageId) {
  const item = await SessionPackage.findOne({ _id: packageId, clinicId })
  if (!item) {
    throw new ApiError(404, 'Package not found')
  }
  const assigned = await PatientPackage.countDocuments({ clinicId, packageId })
  if (assigned > 0) {
    throw new ApiError(409, 'Package is assigned to patients')
  }
  await item.deleteOne()
  return { id: packageId }
}

/**
 * Takes back a package given by mistake, with the invoice it was sold on. Only
 * while none of it was used, and only once nothing is left paid on that invoice:
 * money taken is refunded first.
 */
export async function deleteEnrollment(clinicId, enrollmentId) {
  const enrollment = await PatientPackage.findOne({ _id: enrollmentId, clinicId })
  if (!enrollment) {
    throw new ApiError(404, 'Package assignment not found')
  }
  if (enrollment.sessionsUsed > 0 || enrollment.pulsesUsed > 0) {
    throw new ApiError(409, 'Package assignment is in use')
  }
  // Under the patient's money lock, so no payment lands on the invoice meanwhile.
  return withPatientLock(clinicId, enrollment.patientId, async () => {
    const invoice = enrollment.invoiceId ? await Invoice.findOne({ _id: enrollment.invoiceId, clinicId }) : null
    if (invoice) {
      const payments = await Payment.find({ clinicId, invoiceId: invoice._id }).select('kind amount')
      const paid = payments.reduce((sum, item) => sum + (item.kind === 'refund' ? -item.amount : item.amount), 0)
      if (paid > 0) throw new ApiError(409, 'Refund the payments on this package before removing it')
    }
    // Only if no visit took a session meanwhile.
    const { deletedCount } = await PatientPackage.deleteOne({ _id: enrollment._id, clinicId, sessionsUsed: 0, pulsesUsed: 0 })
    if (!deletedCount) throw new ApiError(409, 'Package assignment is in use')
    if (invoice) await dropInvoiceAndPayments(clinicId, invoice)
    return { id: enrollmentId }
  })
}

export async function useEnrollment(clinicId, enrollmentId) {
  const enrollment = await PatientPackage.findOne({ _id: enrollmentId, clinicId })
  if (!enrollment) throw new ApiError(404, 'Package assignment not found')
  return consumeEnrollment(clinicId, enrollmentId, enrollment.patientId.toString())
}
