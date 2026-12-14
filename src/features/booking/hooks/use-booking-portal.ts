import { useMutation, useQuery } from '@tanstack/react-query'
import { refreshClinicData } from '../../../lib/query-client.ts'
import { bookingService } from '../services/booking-service.ts'
import type { BookingPatientValues } from '../types/booking.types.ts'
import type { SiteScreeningInput } from '../../../types/screening.types.ts'

export function useBookingPortal(slug: string) {
  return useQuery({
    queryKey: ['booking', slug],
    queryFn: () => bookingService.load(slug),
    enabled: Boolean(slug),
  })
}

export function useBookingSlots(slug: string, doctorId: string, date: string, serviceId?: string) {
  return useQuery({
    queryKey: ['booking', slug, 'slots', doctorId, date, serviceId],
    queryFn: () => bookingService.slots(slug, doctorId, date, serviceId),
    enabled: Boolean(slug && doctorId && date),
  })
}

export function useSubmitBooking() {
  return useMutation({
    mutationFn: (input: {
      slug: string
      clinicId: string
      specialtyId: string
      doctorId: string
      serviceId?: string
      date: string
      time: string
      screening?: SiteScreeningInput | null
    } & BookingPatientValues) => bookingService.create(input),
    onSuccess: () => refreshClinicData(),
  })
}
