import { ApiError } from '../../utils/api-error.js'
import { assertClinicDepartment } from '../clinics/clinic-type.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Doctor, doctorSpecialtyFilter } from '../doctors/doctor.model.js'
import { Service } from '../services/service.model.js'
import { removeService } from '../services/service.service.js'
import { Specialty } from './specialty.model.js'

export async function createSpecialty(clinicId, input) {
  await assertClinicDepartment(clinicId, input.department)
  // A name the owner deleted earlier comes back as that same specialty, so its
  // old visits and the new ones share it.
  const deleted = await Specialty.findOne({ clinicId, name: input.name, deletedAt: { $ne: null } })
  if (deleted) {
    Object.assign(deleted, {
      department: input.department,
      description: input.description || '',
      active: input.active ?? true,
      deletedAt: null,
    })
    await deleted.save()
    return deleted.toSafeObject()
  }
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
  const specialty = await Specialty.findOne({ _id: specialtyId, clinicId, deletedAt: null })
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

/**
 * Removes a specialty nobody uses. The clinic owner can delete one in use too:
 * its services go with it, clinicians keep their other specialties, and one
 * left with none is stopped (on leave) until given a new one. It stays stored,
 * out of every list, only while old records still point at it.
 */
export async function deleteSpecialty(clinicId, specialtyId, { force = false } = {}) {
  const specialty = await Specialty.findOne({ _id: specialtyId, clinicId, deletedAt: null })
  if (!specialty) {
    throw new ApiError(404, 'Specialty not found')
  }

  const [doctors, services] = await Promise.all([
    Doctor.find({ clinicId, ...doctorSpecialtyFilter(specialtyId) }),
    Service.find({ clinicId, specialtyId, deletedAt: null }),
  ])

  if (!force && (doctors.length > 0 || services.length > 0)) {
    throw new ApiError(409, 'Specialty is in use by doctors or services')
  }

  for (const service of services) {
    await removeService(clinicId, service, { force: true })
  }

  let doctorsStopped = 0
  for (const doctor of doctors) {
    const remaining = doctor.allSpecialtyIds().filter((id) => id !== specialty._id.toString())
    if (remaining.length) {
      doctor.specialtyIds = remaining
      if (doctor.specialtyId.toString() === specialty._id.toString()) doctor.specialtyId = remaining[0]
    } else {
      // Its only specialty: the record still names it until a new one is chosen.
      if (doctor.status !== 'on-leave') doctorsStopped += 1
      doctor.status = 'on-leave'
    }
    await doctor.save()
  }

  const stillUsed = await Promise.all([
    Doctor.exists({ clinicId, ...doctorSpecialtyFilter(specialtyId) }),
    Service.exists({ clinicId, specialtyId }),
    Appointment.exists({ clinicId, specialtyId }),
  ])
  if (stillUsed.some(Boolean)) {
    specialty.active = false
    specialty.deletedAt = new Date()
    await specialty.save()
  } else {
    await specialty.deleteOne()
  }
  return { id: specialtyId, doctorsStopped }
}
