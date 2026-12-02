import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'
import { Doctor } from './doctor.model.js'

// Checks that the specialty and services belong to this clinic, and that every
// service is in the same department as the clinician's specialty.
// Returns the clinician's department.
async function resolveClinicianLinks(clinicId, { specialtyId, serviceIds }) {
  const specialty = await Specialty.findOne({ _id: specialtyId, clinicId })
  if (!specialty) {
    throw new ApiError(400, 'Specialty does not belong to this clinic')
  }

  if (serviceIds?.length) {
    const services = await Service.find({ clinicId, _id: { $in: serviceIds } })
    if (services.length !== new Set(serviceIds.map(String)).size) {
      throw new ApiError(400, 'One or more services do not belong to this clinic')
    }
    if (services.some((service) => service.department !== specialty.department)) {
      throw new ApiError(400, 'Services must be in the same department as the clinician')
    }
  }

  return specialty.department
}

export async function createDoctor(clinicId, input) {
  const department = await resolveClinicianLinks(clinicId, input)
  const doctor = await Doctor.create({
    clinicId,
    firstName: input.firstName,
    lastName: input.lastName,
    specialtyId: input.specialtyId,
    department,
    email: input.email.toLowerCase(),
    phone: input.phone,
    status: input.status || 'active',
    yearsExperience: input.yearsExperience || 0,
    bio: input.bio || '',
    serviceIds: input.serviceIds || [],
    workingHours: input.workingHours,
  })
  return doctor.toSafeObject()
}

export async function listDoctors(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.specialtyId) {
    filter.specialtyId = query.specialtyId
  }
  if (query.department) {
    filter.department = query.department
  }
  if (query.status && query.status !== 'all') {
    filter.status = query.status
  }
  if (query.search) {
    const search = query.search.trim()
    filter.$or = [
      { firstName: new RegExp(search, 'i') },
      { lastName: new RegExp(search, 'i') },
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

  const department = await resolveClinicianLinks(clinicId, {
    specialtyId: input.specialtyId || doctor.specialtyId,
    serviceIds: input.serviceIds || doctor.serviceIds.map((id) => id.toString()),
  })

  Object.assign(doctor, input)
  doctor.department = department
  if (input.email) {
    doctor.email = input.email.toLowerCase()
  }
  await doctor.save()
  return doctor.toSafeObject()
}

// Finds the clinician profile of a signed-in user in this clinic. A profile is
// linked by userId, or, until it is linked, by the same email address.
export async function findClinicianForUser(clinicId, user) {
  const byUser = await Doctor.findOne({ clinicId, userId: user._id })
  if (byUser) {
    return byUser
  }
  const byEmail = await Doctor.findOne({ clinicId, email: user.email.toLowerCase(), userId: null })
  if (byEmail) {
    byEmail.userId = user._id
    await byEmail.save()
  }
  return byEmail
}

export async function getMyClinicianProfile(clinicId, user) {
  const doctor = await findClinicianForUser(clinicId, user)
  return doctor ? doctor.toSafeObject() : null
}
