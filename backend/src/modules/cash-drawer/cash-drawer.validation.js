import { z } from 'zod'

export const closeShiftSchema = z.object({
  body: z.object({
    countedCash: z.number().min(0).max(10_000_000),
    notes: z.string().trim().max(500).optional(),
  }),
})
