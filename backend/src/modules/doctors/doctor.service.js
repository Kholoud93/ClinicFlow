import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'
import { Doctor } from './doctor.model.js'

async function assertClinicLinks(clinicId, { specialtyId, serviceIds }) {
  if (specialtyId) {
    const specialty = await Specialty.findOne({ _id: specialtyId, clinicId })
    if (!specialty) {
      throw new ApiError(400, 'Specialty does not belong to this clinic')
    }
  }

  if (serviceIds?.length) {
    const count = await Service.countDocuments({
      clinicId,
      _id: { $in: serviceIds },
    })
    if (count !== serviceIds.length) {
      throw new ApiError(400, 'One or more services do not belong to this clinic')
    }
  }
}

export async function createDoctor(clinicId, input) {
  await assertClinicLinks(clinicId, input)
  const doctor = await Doctor.create({
    clinicId,
    firstName: input.firstName,
    lastName: input.lastName,
    specialtyId: input.specialtyId,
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

  await assertClinicLinks(clinicId, {
    specialtyId: input.specialtyId,
    serviceIds: input.serviceIds,
  })

  Object.assign(doctor, input)
  if (input.email) {
    doctor.email = input.email.toLowerCase()
  }
  await doctor.save()
  return doctor.toSafeObject()
}
