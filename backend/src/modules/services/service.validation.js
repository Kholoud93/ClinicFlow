import { z } from 'zod'
import { APPOINTMENT_MODE, CURRENCIES, VISIT_TYPES } from '../../constants/roles.js'

export const createServiceSchema = z.object({
  body: z.object({
    specialtyId: z.string().min(1),
    name: z.string().trim().min(2).max(120),
    durationMinutes: z.number().int().min(5).max(480),
    price: z.number().min(0),
    mode: z.enum(Object.values(APPOINTMENT_MODE)).optional(),
    currency: z.enum(CURRENCIES).optional(),
    visitType: z.enum(['', ...VISIT_TYPES]).optional(),
    surgery: z.boolean().optional(),
    pricePerPulse: z.number().min(0).max(100000).optional(),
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
