import { z } from 'zod'

export const visitNoteSchema = z.object({
  body: z.object({
    transcript: z.string().trim().min(10).max(12000),
    patientId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  }),
})
