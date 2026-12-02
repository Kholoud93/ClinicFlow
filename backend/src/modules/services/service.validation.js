import { z } from 'zod'

export const createServiceSchema = z.object({
  body: z.object({
    specialtyId: z.string().min(1),
    name: z.string().trim().min(2).max(120),
    durationMinutes: z.number().int().min(5).max(480),
    price: z.number().min(0),
    active: z.boolean().optional(),
  }),
})

export const updateServiceSchema = z.object({
  params: z.object({ serviceId: z.string().min(1) }),
  body: createServiceSchema.shape.body.partial(),
})

export const serviceIdSchema = z.object({
  params: z.object({ serviceId: z.string().min(1) }),
})
