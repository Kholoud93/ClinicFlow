import { z } from 'zod'

export const createPatientSchema = z.object({
  body: z.object({
    firstName: z.string().trim().min(2).max(80),
    lastName: z.string().trim().min(2).max(80),
    email: z.string().trim().email().or(z.literal('')).optional(),
    phone: z.string().trim().min(8).max(30),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    gender: z.enum(['female', 'male']),
    status: z.enum(['active', 'inactive']).optional(),
    notes: z.string().trim().max(2000).optional(),
  }),
})

export const updatePatientSchema = z.object({
  params: z.object({ patientId: z.string().min(1) }),
  body: createPatientSchema.shape.body.partial(),
})

export const patientIdSchema = z.object({
  params: z.object({ patientId: z.string().min(1) }),
})

export const listPatientsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    search: z.string().optional(),
    status: z.enum(['active', 'inactive', 'all']).optional(),
  }),
})
