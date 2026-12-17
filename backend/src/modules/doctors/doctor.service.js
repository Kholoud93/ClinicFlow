import { ApiError } from '../../utils/api-error.js'
import { escapeRegExp, looseNameRegExp } from '../../utils/regexp.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { APPOINTMENT_STATUS } from '../../constants/roles.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'
import { Doctor, doctorSpecialtyFilter } from './doctor.model.js'
import { assertDollarServicesAllowed } from './owner-clinician.js'

// The specialties chosen in a request: the list, or the single older field.
function requestedSpecialtyIds(input) {
  if (input.specialtyIds?.length) return [...new Set(input.specialtyIds.map(String))]
  return input.specialtyId ? [String(input.specialtyId)] : []
}

// Checks that the specialties and services belong to this clinic, that the
// specialties share one department, and that every service is in it.
// Returns the clinician's department.
async function resolveClinicianLinks(clinicId, { specialtyIds, serviceIds, clinician = null }) {
  const specialties = await Specialty.find({ _id: { $in: specialtyIds }, clinicId, deletedAt: null })
  if (!specialtyIds.length || specialties.length !== specialtyIds.length) {
    throw new ApiError(400, 'Specialty does not belong to this clinic')
  }
  const specialty = specialties[0]
  if (specialties.some((item) => item.department !== specialty.department)) {
    throw new ApiError(400, 'All specialties must be in the same department', [
      { path: 'specialtyIds', message: 'All specialties must be in the same department' },
    ])
  }

  if (serviceIds?.length) {
    const services = await Service.find({ clinicId, _id: { $in: serviceIds }, deletedAt: null })
    if (services.length !== new Set(serviceIds.map(String)).size) {
      throw new ApiError(400, 'One or more services do not belong to this clinic')
    }
    if (services.some((service) => service.department !== specialty.department)) {
      throw new ApiError(400, 'Services must be in the same department as the clinician')
    }
    // Checked when the services are chosen, so a clinician keeps any older ones until edited.
    if (clinician) await assertDollarServicesAllowed(clinicId, clinician, services)
  }

  return specialty.department
}

export async function createDoctor(clinicId, input) {
  const specialtyIds = requestedSpecialtyIds(input)
  const department = await resolveClinicianLinks(clinicId, { specialtyIds, serviceIds: input.serviceIds, clinician: { email: input.email } })
  // Adding back someone who was removed brings back their profile with their old visits.
  const removed = await Doctor.findOne({ clinicId, email: input.email.toLowerCase(), deletedAt: { $ne: null } })
  if (removed) {
    Object.assign(removed, {
      firstName: input.firstName,
      lastName: input.lastName,
      nameAr: input.nameAr || '',
      specialtyId: specialtyIds[0],
      specialtyIds,
      department,
      phone: input.phone,
      status: input.status || 'active',
      yearsExperience: input.yearsExperience || 0,
      bio: input.bio || '',
      serviceIds: input.serviceIds || [],
      byArrival: Boolean(input.byArrival),
      deletedAt: null,
    })
    if (input.workingHours) removed.workingHours = input.workingHours
    await removed.save()
    return removed.toSafeObject()
  }
  const doctor = await Doctor.create({
    clinicId,
    firstName: input.firstName,
    lastName: input.lastName,
    nameAr: input.nameAr || '',
    specialtyId: specialtyIds[0],
    specialtyIds,
    department,
    email: input.email.toLowerCase(),
    phone: input.phone,
    status: input.status || 'active',
    yearsExperience: input.yearsExperience || 0,
    bio: input.bio || '',
    serviceIds: input.serviceIds || [],
    workingHours: input.workingHours,
    byArrival: Boolean(input.byArrival),
  })
  return doctor.toSafeObject()
}

export async function listDoctors(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.specialtyId) {
    filter.$and = [doctorSpecialtyFilter(query.specialtyId)]
  }
  if (query.department) {
    filter.department = query.department
  }
  if (query.status && query.status !== 'all') {
    filter.status = query.status
  }
  if (query.search) {
    const search = escapeRegExp(query.search.trim())
    filter.$or = [
      { firstName: looseNameRegExp(query.search.trim()) },
      { lastName: looseNameRegExp(query.search.trim()) },
      { email: new RegExp(search, 'i') },
    ]
  }

  const [items, total] = await Promise.all([
    Doctor.find(filter).sort({ lastName: 1, firstName: 1 }).skip(skip).limit(limit),
    Doctor.countDocuments(filter),
  ])

  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

export async function getDoctor(clinicId, doctorId) {
  const doctor = await Doctor.findOne({ _id: doctorId, clinicId })
  if (!doctor) {
    throw new ApiError(404, 'Doctor not found')
  }
  return doctor.toSafeObject()
}

export async function updateDoctor(clinicId, doctorId, input) {
  const doctor = await Doctor.findOne({ _id: doctorId, clinicId })
  if (!doctor) {
    throw new ApiError(404, 'Doctor not found')
  }

  const requested = requestedSpecialtyIds(input)
  const specialtyIds = requested.length ? requested : doctor.allSpecialtyIds()
  const department = await resolveClinicianLinks(clinicId, {
    specialtyIds,
    serviceIds: input.serviceIds || doctor.serviceIds.map((id) => id.toString()),
    clinician: input.serviceIds || input.email ? { userId: doctor.userId, email: input.email || doctor.email } : null,
  })

  const { specialtyId: _specialtyId, specialtyIds: _specialtyIds, ...rest } = input
  Object.assign(doctor, rest)
  doctor.specialtyId = specialtyIds[0]
  doctor.specialtyIds = specialtyIds
  doctor.department = department
  if (input.email) {
    doctor.email = input.email.toLowerCase()
  }
  await doctor.save()
  return doctor.toSafeObject()
}

export async function deleteDoctor(clinicId, doctorId, { force = false } = {}) {
  const doctor = await Doctor.findOne({ _id: doctorId, clinicId, deletedAt: null })
  if (!doctor) {
    throw new ApiError(404, 'Doctor not found')
  }
  const appointmentCount = await Appointment.countDocuments({ clinicId, doctorId })
  if (appointmentCount > 0 && !force) {
    throw new ApiError(409, 'Doctor is used by appointments')
  }
  // The owner or an admin removes one with visits: gone from lists and booking,
  // coming bookings cancelled, past visits and pay kept under their name.
  if (appointmentCount > 0) {
    await Appointment.updateMany(
      { clinicId, doctorId, startAt: { $gte: new Date() }, status: { $in: [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED] } },
      { $set: { status: APPOINTMENT_STATUS.CANCELLED } },
    )
    doctor.deletedAt = new Date()
    doctor.status = 'on-leave'
    await doctor.save()
    return { id: doctorId, archived: true }
  }
  await doctor.deleteOne()
  return { id: doctorId }
}

// Finds the clinician profile of a signed-in user in this clinic. A profile is
// linked by userId, or, until it is linked, by the same email address.
export async function findClinicianForUser(clinicId, user) {
  const byUser = await Doctor.findOne({ clinicId, userId: user._id, deletedAt: null })
  if (byUser) {
    return byUser
  }
  const byEmail = await Doctor.findOne({ clinicId, email: user.email.toLowerCase(), userId: null, deletedAt: null })
  if (byEmail) {
    byEmail.userId = user._id
    byEmail.photo = user.photo || ''
    await byEmail.save()
  }
  return byEmail
}

export async function getMyClinicianProfile(clinicId, user) {
  const doctor = await findClinicianForUser(clinicId, user)
  return doctor ? doctor.toSafeObject() : null
}
