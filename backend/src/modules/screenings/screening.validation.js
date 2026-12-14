import { z } from 'zod'

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id')

/** A site test sent with a booking (see the booking schema). */
export const screeningInput = z.object({
  test: z.string().trim().min(1).max(40),
  instrument: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(160),
  score: z.number().min(0).max(1000),
  max: z.number().min(1).max(1000),
  band: z.string().trim().max(300).optional(),
  level: z.number().int().min(0).max(3),
  answers: z.array(z.number().int().min(0).max(10)).max(40),
  items: z.array(z.object({ question: z.string().trim().min(1).max(800), answer: z.string().trim().min(1).max(160) })).max(40),
})

export const listScreeningsSchema = z.object({
  query: z.object({ patientId: objectId }),
})
