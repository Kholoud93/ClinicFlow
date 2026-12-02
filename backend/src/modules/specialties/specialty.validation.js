import { z } from 'zod'
import { DEPARTMENTS } from '../../constants/roles.js'

export const createSpecialtySchema = z.object({
  body: z.object({
    department: z.enum(DEPARTMENTS),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(1000).optional(),
    active: z.boolean().optional(),
  }),
})

export const updateSpecialtySchema = z.object({
  params: z.object({ specialtyId: z.string().min(1) }),
  body: createSpecialtySchema.shape.body.partial(),
})

export const specialtyIdSchema = z.object({
  params: z.object({ specialtyId: z.string().min(1) }),
})
