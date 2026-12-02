import { ApiError } from '../../utils/api-error.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Service } from '../services/service.model.js'
import { Specialty } from './specialty.model.js'

export async function createSpecialty(clinicId, input) {
  const specialty = await Specialty.create({
    clinicId,
    name: input.name,
    description: input.description || '',
    active: input.active ?? true,
  })
  return specialty.toSafeObject()
}

export async function listSpecialties(clinicId, { activeOnly = false } = {}) {
  const filter = { clinicId }
  if (activeOnly) {
    filter.active = true
  }
  const items = await Specialty.find(filter).sort({ name: 1 })
  return items.map((item) => item.toSafeObject())
}

export async function updateSpecialty(clinicId, specialtyId, input) {
  const specialty = await Specialty.findOne({ _id: specialtyId, clinicId })
  if (!specialty) {
    throw new ApiError(404, 'Specialty not found')
  }
  Object.assign(specialty, input)
  await specialty.save()
  return specialty.toSafeObject()
}

export async function deleteSpecialty(clinicId, specialtyId) {
  const specialty = await Specialty.findOne({ _id: specialtyId, clinicId })
  if (!specialty) {
    throw new ApiError(404, 'Specialty not found')
  }

  const [doctorCount, serviceCount] = await Promise.all([
    Doctor.countDocuments({ clinicId, specialtyId }),
    Service.countDocuments({ clinicId, specialtyId }),
  ])

  if (doctorCount > 0 || serviceCount > 0) {
    throw new ApiError(409, 'Specialty is in use by doctors or services')
  }

  await specialty.deleteOne()
  return { id: specialtyId }
}
