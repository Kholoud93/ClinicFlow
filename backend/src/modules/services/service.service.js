import { ApiError } from '../../utils/api-error.js'
import { Appointment, pulsesFromPackages } from '../appointments/appointment.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { assertDollarServicesAllowed } from '../doctors/owner-clinician.js'
import { Invoice } from '../invoices/invoice.model.js'
import { APPOINTMENT_STATUS, INVOICE_STATUS } from '../../constants/roles.js'
import { Specialty } from '../specialties/specialty.model.js'
import { Service } from './service.model.js'

export async function createService(clinicId, input) {
  const specialty = await Specialty.findOne({ _id: input.specialtyId, clinicId, deletedAt: null })
  if (!specialty) {
    throw new ApiError(400, 'Specialty does not belong to this clinic')
  }

  const service = await Service.create({
    clinicId,
    specialtyId: input.specialtyId,
    department: specialty.department,
    name: input.name,
    durationMinutes: input.durationMinutes,
    price: input.price,
    mode: input.mode,
    currency: input.currency ?? 'EGP',
    visitType: input.visitType ?? '',
    surgery: input.surgery ?? false,
    pricePerPulse: input.pricePerPulse ?? 0,
    ...(input.doctorShare ? { doctorShare: input.doctorShare } : {}),
    active: input.active ?? true,
    onSite: input.onSite ?? true,
  })
  return service.toSafeObject()
}

export async function listServices(clinicId, { activeOnly = false, department } = {}) {
  const filter = { clinicId }
  if (department) {
    filter.department = department
  }
  if (activeOnly) {
    filter.active = true
  }
  const items = await Service.find(filter).sort({ name: 1 })
  return items.map((item) => item.toSafeObject())
}

/**
 * A service stops being charged by the pulse only once no visit of it has
 * pulses still to bill, or those visits would bill the flat price instead.
 * A visit its packages fully covered (and with no session fee) has nothing to bill.
 */
async function assertNoPulsesToBill(clinicId, service, newPrice) {
  const visits = await Appointment.find({
    clinicId,
    serviceId: service._id,
    pulses: { $ne: null },
    status: { $nin: [APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW] },
  }).select('_id pulses pulseDraws')
  // Still owed by the pulse, or about to be billed the new flat price instead.
  const toBill = visits.filter((visit) => newPrice > 0 || service.price > 0 || visit.pulses > pulsesFromPackages(visit))
  if (toBill.length === 0) return
  const billed = await Invoice.countDocuments({ clinicId, appointmentId: { $in: toBill.map((item) => item._id) }, status: { $ne: INVOICE_STATUS.VOID } })
  if (billed < toBill.length) {
    throw new ApiError(409, 'Some visits of this service have pulses not billed yet; bill or clear them first')
  }
}

/**
 * A deposit is in pounds and never pays a dollar invoice: a service whose visits still to
 * be billed hold one stays in pounds. A no-show's kept deposit is never billed, so it
 * doesn't count.
 */
async function assertNoPoundDeposits(clinicId, serviceId) {
  const held = await Appointment.find({
    clinicId,
    serviceId,
    status: { $nin: [APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW] },
    'deposit.amount': { $gt: 0 },
  }).select('_id')
  if (!held.length) return
  const billed = await Invoice.distinct('appointmentId', { clinicId, appointmentId: { $in: held.map((item) => item._id) }, status: { $ne: INVOICE_STATUS.VOID } })
  if (billed.length < held.length) {
    throw new ApiError(409, 'Visits of this service hold a deposit in pounds; bill them or remove the deposit before pricing it in dollars')
  }
}

export async function updateService(clinicId, serviceId, input) {
  const service = await Service.findOne({ _id: serviceId, clinicId, deletedAt: null })
  if (!service) {
    throw new ApiError(404, 'Service not found')
  }
  const departmentBefore = service.department

  if (input.specialtyId && input.specialtyId !== service.specialtyId.toString()) {
    const specialty = await Specialty.findOne({ _id: input.specialtyId, clinicId })
    if (!specialty) {
      throw new ApiError(400, 'Specialty does not belong to this clinic')
    }
    if (specialty.department !== service.department) {
      const offeredBy = await Doctor.countDocuments({ clinicId, serviceIds: service._id })
      if (offeredBy > 0) {
        throw new ApiError(409, 'Cannot move a service offered by clinicians to another department')
      }
    }
    service.department = specialty.department
  }

  // A service turned into dollars can only stay with the owner's own profile.
  if (input.currency === 'USD' && service.currency !== 'USD') {
    const offering = await Doctor.find({ clinicId, serviceIds: service._id }).select('userId email')
    for (const clinician of offering) await assertDollarServicesAllowed(clinicId, clinician, [{ currency: 'USD' }])
    await assertNoPoundDeposits(clinicId, service._id)
  }
  const turnsDollars = input.currency === 'USD' && service.currency !== 'USD'

  const stopsPulses = service.pricePerPulse > 0 && input.pricePerPulse === 0
  const before = { price: service.price, pricePerPulse: service.pricePerPulse }
  if (stopsPulses) await assertNoPulsesToBill(clinicId, service, input.price ?? service.price)
  // Everything this change touches, as it was: a check failing after the save undoes all of it.
  const snapshot = Object.fromEntries(Object.keys(input).map((key) => {
    const value = service.get(key)
    return [key, value && typeof value === 'object' && typeof value.toObject === 'function' ? value.toObject() : value]
  }))
  snapshot.department = departmentBefore
  Object.assign(service, input)
  await service.save()
  try {
    // Checked again once saved: a deposit taken, or pulses recorded, meanwhile undo the change.
    if (turnsDollars) await assertNoPoundDeposits(clinicId, service._id)
    if (stopsPulses) await assertNoPulsesToBill(clinicId, { ...before, _id: service._id }, service.price)
  } catch (error) {
    service.set(snapshot)
    await service.save()
    throw error
  }
  return service.toSafeObject()
}

/**
 * Removes a service. One that visits still use is switched off instead, unless
 * the clinic owner deletes it: then it leaves every list and picker (and the
 * clinicians offering it) but stays stored so those visits keep its name.
 */
export async function deleteService(clinicId, serviceId, { force = false } = {}) {
  const service = await Service.findOne({ _id: serviceId, clinicId, deletedAt: null })
  if (!service) {
    throw new ApiError(404, 'Service not found')
  }
  return removeService(clinicId, service, { force })
}

export async function removeService(clinicId, service, { force = false } = {}) {
  const id = service._id.toString()
  const inUse = force
    ? await Appointment.exists({ clinicId, serviceId: service._id })
    : await Appointment.exists({ clinicId, serviceId: service._id, status: { $ne: 'cancelled' } })
  if (inUse && !force) {
    // Its visits still point at it, so it is switched off instead of removed.
    if (service.active) {
      service.active = false
      await service.save()
    }
    return { id, deactivated: true }
  }

  await Doctor.updateMany({ clinicId, serviceIds: service._id }, { $pull: { serviceIds: service._id } })
  if (inUse) {
    service.active = false
    service.deletedAt = new Date()
    await service.save()
  } else {
    await service.deleteOne()
  }
  return { id }
}

const serviceKey = (specialtyId, name) => `${specialtyId}|${name.replace(/\s+/g, ' ').trim().toLowerCase()}`

/**
 * Adds a clinic's services from another system (Dentolize's procedures.csv) in
 * one go, each under the specialty chosen for its group and offered by the
 * clinicians chosen for it. A service already here under that name is left as it is.
 */
export async function importServices(clinicId, { services, dryRun = false }) {
  const [specialties, existing, doctors] = await Promise.all([
    Specialty.find({ clinicId, deletedAt: null }).select('department'),
    Service.find({ clinicId, deletedAt: null }).select('specialtyId name'),
    Doctor.find({ clinicId }).select('specialtyId specialtyIds serviceIds'),
  ])
  const specialtyById = new Map(specialties.map((item) => [item._id.toString(), item]))
  const seen = new Set(existing.map((item) => serviceKey(item.specialtyId.toString(), item.name)))

  const results = services.map((item) => {
    const specialty = specialtyById.get(item.specialtyId)
    if (!specialty) return { ...item, status: 'no-specialty' }
    const key = serviceKey(item.specialtyId, item.name)
    if (seen.has(key)) return { ...item, status: 'duplicate' }
    seen.add(key)
    // Only clinicians of that specialty can be booked for it.
    const offeredBy = doctors.filter((doctor) => item.doctorIds?.includes(doctor._id.toString()) && doctor.hasSpecialty(specialty._id))
    return { ...item, specialty, offeredBy, status: 'ready' }
  })

  const ready = results.filter((item) => item.status === 'ready')
  if (!dryRun && ready.length) {
    const created = await Service.insertMany(
      ready.map((item) => ({
        clinicId,
        specialtyId: item.specialty._id,
        department: item.specialty.department,
        name: item.name,
        durationMinutes: item.durationMinutes,
        price: item.price,
        mode: item.mode,
        // A therapy service is a session unless said otherwise.
        visitType: item.visitType ?? (item.specialty.department === 'therapy' ? 'session' : ''),
      })),
      { ordered: true },
    )
    const links = new Map()
    ready.forEach((item, index) => {
      item.status = 'created'
      for (const doctor of item.offeredBy) links.set(doctor._id.toString(), [...(links.get(doctor._id.toString()) ?? []), created[index]._id])
    })
    await Promise.all([...links].map(([doctorId, ids]) => Doctor.updateOne({ _id: doctorId, clinicId }, { $addToSet: { serviceIds: { $each: ids } } })))
  }

  return {
    dryRun,
    total: results.length,
    ready: dryRun ? ready.length : 0,
    created: dryRun ? 0 : ready.length,
    duplicates: results.filter((item) => item.status === 'duplicate').length,
    rows: results.map((item) => ({ name: item.name, status: item.status, doctors: item.offeredBy?.length ?? 0 })),
  }
}
