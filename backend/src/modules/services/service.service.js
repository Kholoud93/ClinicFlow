import { ApiError } from '../../utils/api-error.js'
import { Appointment } from '../appointments/appointment.model.js'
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
    name: input.name,
    durationMinutes: input.durationMinutes,
    price: input.price,
    active: input.active ?? true,
  })
  return service.toSafeObject()
}

export async function listServices(clinicId, { activeOnly = false } = {}) {
  const filter = { clinicId }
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

  if (input.specialtyId) {
    const specialty = await Specialty.findOne({ _id: input.specialtyId, clinicId })
    if (!specialty) {
      throw new ApiError(400, 'Specialty does not belong to this clinic')
    }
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
