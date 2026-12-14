import { bookingApi } from '../../../services/clinic-api.ts'
import type { BookingCatalog, BookingPatientValues } from '../types/booking.types.ts'
import type { SiteScreeningInput } from '../../../types/screening.types.ts'

export const bookingService = {
  load(slug: string): Promise<BookingCatalog | null> {
    return bookingApi.load(slug)
  },

  slots(slug: string, doctorId: string, date: string, serviceId?: string) {
    return bookingApi.slots(slug, doctorId, date, serviceId)
  },

  async create(input: {
    slug: string
    clinicId: string
    specialtyId: string
    doctorId: string
    serviceId?: string
    date: string
    time: string
    screening?: SiteScreeningInput | null
  } & BookingPatientValues) {
    const catalog = await bookingApi.load(input.slug)
    if (!catalog) {
      throw new Error('slot')
    }
    const chosen = input.serviceId ? catalog.services.find((item) => item.id === input.serviceId) : undefined
    const service = chosen ?? bookingApi.resolveService(
      input.clinicId,
      input.specialtyId,
      input.doctorId,
      catalog.services,
      catalog.doctors,
    )
    if (!service) {
      throw new Error('no-service')
    }
    return bookingApi.create({
      slug: input.slug,
      specialtyId: input.specialtyId,
      doctorId: input.doctorId,
      serviceId: service.id,
      date: input.date,
      time: input.time,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      email: input.email,
      gender: input.gender,
      dateOfBirth: input.dateOfBirth,
      reason: input.reason,
      screening: input.screening,
    })
  },
}
