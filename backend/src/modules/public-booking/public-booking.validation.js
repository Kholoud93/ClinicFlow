import { z } from 'zod'
import { phoneDigits } from '../../utils/phone-digits.js'
import { screeningInput } from '../screenings/screening.validation.js'

export const slugSchema = z.object({
  params: z.object({ slug: z.string().min(1) }),
})

export const publicDoctorSchema = z.object({
  params: z.object({ slug: z.string().min(1), doctorId: z.string().regex(/^[a-f\d]{24}$/i, 'Doctor not found') }),
})

export const publicDoctorsSchema = z.object({
  params: z.object({ slug: z.string().min(1) }),
  query: z.object({
    specialtyId: z.string().optional(),
  }),
})

export const publicSlotsSchema = z.object({
  params: z.object({ slug: z.string().min(1) }),
  query: z.object({
    doctorId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  serviceId: z.string().optional(),
  }),
})

const visitorFields = {
  serviceId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(8).max(30).refine((value) => phoneDigits(value).length >= 8, 'Enter a phone number with at least 8 digits'),
  email: z.string().trim().email().or(z.literal('')).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  gender: z.enum(['female', 'male']),
  reason: z.string().trim().max(2000).optional(),
  // From a clinic's own site: the nationality as the file shows it, and its country code.
  nationality: z.string().trim().max(60).optional(),
  nationalityCode: z.string().regex(/^[A-Z]{2}$/).optional(),
}

export const publicBookSchema = z.object({
  params: z.object({ slug: z.string().min(1) }),
  body: z.object({
    ...visitorFields,
    specialtyId: z.string().min(1),
    doctorId: z.string().min(1),
    // A short test from the clinic's site the visitor chose to send with the booking.
    screening: screeningInput.optional(),
  }),
})

export const referenceSchema = z.object({
  params: z.object({ reference: z.string().min(1) }),
})

export const publicTestSlotsSchema = z.object({
  params: z.object({ slug: z.string().min(1) }),
  query: z.object({
  serviceId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
})

export const publicTestBookSchema = z.object({
  params: z.object({ slug: z.string().min(1) }),
  body: z.object(visitorFields),
})
