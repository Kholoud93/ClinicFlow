import { z } from 'zod'
import { DEPARTMENTS } from '../../constants/roles.js'

const workingHour = z.object({
  day: z.number().int().min(0).max(6),
  enabled: z.boolean(),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
})

export const createDoctorSchema = z.object({
  body: z.object({
    firstName: z.string().trim().min(2).max(80),
    lastName: z.string().trim().min(2).max(80),
    specialtyId: z.string().min(1),
    email: z.string().trim().email(),
    phone: z.string().trim().min(8).max(30),
    status: z.enum(['active', 'on-leave']).optional(),
    yearsExperience: z.number().int().min(0).max(80).optional(),
    bio: z.string().trim().max(2000).optional(),
    serviceIds: z.array(z.string().min(1)).default([]),
    workingHours: z.array(workingHour).length(7).optional(),
  }),
})

export const updateDoctorSchema = z.object({
  params: z.object({ doctorId: z.string().min(1) }),
  body: createDoctorSchema.shape.body.partial(),
})

export const doctorIdSchema = z.object({
  params: z.object({ doctorId: z.string().min(1) }),
})

export const listDoctorsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    search: z.string().optional(),
    specialtyId: z.string().optional(),
    department: z.enum(DEPARTMENTS).optional(),
    status: z.enum(['active', 'on-leave', 'all']).optional(),
  }),
})
