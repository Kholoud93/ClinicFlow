import { ApiError } from '../../utils/api-error.js'
import { assertClinicDepartment } from '../clinics/clinic-type.js'
import { Doctor, doctorSpecialtyFilter } from '../doctors/doctor.model.js'
import { Service } from '../services/service.model.js'
import { Specialty } from './specialty.model.js'

export async function createSpecialty(clinicId, input) {
  await assertClinicDepartment(clinicId, input.department)
  const specialty = await Specialty.create({
    clinicId,
    department: input.department,
    name: input.name,
    description: input.description || '',
    active: input.active ?? true,
  })
  return specialty.toSafeObject()
}

export async function listSpecialties(clinicId, { activeOnly = false, department } = {}) {
  const filter = { clinicId }
  if (department) {
    filter.department = department
  }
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
  if (input.department && input.department !== specialty.department) {
    const [doctorCount, serviceCount] = await Promise.all([
      Doctor.countDocuments({ clinicId, ...doctorSpecialtyFilter(specialtyId) }),
      Service.countDocuments({ clinicId, specialtyId }),
    ])
    if (doctorCount > 0 || serviceCount > 0) {
      throw new ApiError(409, 'Cannot move a specialty that is in use to another department')
    }
    await assertClinicDepartment(clinicId, input.department)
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
    Doctor.countDocuments({ clinicId, ...doctorSpecialtyFilter(specialtyId) }),
    Service.countDocuments({ clinicId, specialtyId }),
  ])

  if (doctorCount > 0 || serviceCount > 0) {
    throw new ApiError(409, 'Specialty is in use by doctors or services')
  }

  await specialty.deleteOne()
  return { id: specialtyId }
}
