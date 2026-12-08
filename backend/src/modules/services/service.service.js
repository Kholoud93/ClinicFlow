import { ApiError } from '../../utils/api-error.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Specialty } from '../specialties/specialty.model.js'
import { Service } from './service.model.js'

export async function createService(clinicId, input) {
  const specialty = await Specialty.findOne({ _id: input.specialtyId, clinicId })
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
    surgery: input.surgery ?? false,
    pricePerPulse: input.pricePerPulse ?? 0,
    active: input.active ?? true,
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

export async function updateService(clinicId, serviceId, input) {
  const service = await Service.findOne({ _id: serviceId, clinicId })
  if (!service) {
    throw new ApiError(404, 'Service not found')
  }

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

  Object.assign(service, input)
  await service.save()
  return service.toSafeObject()
}

export async function deleteService(clinicId, serviceId) {
  const service = await Service.findOne({ _id: serviceId, clinicId })
  if (!service) {
    throw new ApiError(404, 'Service not found')
  }

  const appointmentCount = await Appointment.countDocuments({
    clinicId,
    serviceId,
    status: { $ne: 'cancelled' },
  })
  if (appointmentCount > 0) {
    throw new ApiError(409, 'Service is used by active appointments')
  }

  await service.deleteOne()
  return { id: serviceId }
}
