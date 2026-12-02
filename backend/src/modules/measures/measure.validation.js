import { z } from 'zod'
import { MEASURE_IDS } from './measure-definitions.js'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const answers = z.array(z.number().int().min(0).max(3)).min(1).max(20)

export const recordResponseSchema = z.object({
  body: z.object({
    patientId: z.string().min(1),
    measure: z.enum(MEASURE_IDS),
    answers,
    takenOn: day,
    appointmentId: z.string().min(1).optional(),
    notes: z.string().trim().max(2000).optional(),
  }),
})

export const listResponsesSchema = z.object({
  query: z.object({
    patientId: z.string().optional(),
    measure: z.enum(MEASURE_IDS).optional(),
  }),
})

export const responseIdSchema = z.object({
  params: z.object({ responseId: z.string().min(1) }),
})

export const createRequestSchema = z.object({
  body: z.object({
    patientId: z.string().min(1),
    measures: z.array(z.enum(MEASURE_IDS)).min(1).max(MEASURE_IDS.length),
  }),
})

export const listRequestsSchema = z.object({
  query: z.object({ patientId: z.string().min(1) }),
})

export const requestIdSchema = z.object({
  params: z.object({ requestId: z.string().min(1) }),
})

export const tokenSchema = z.object({
  params: z.object({ token: z.string().min(20).max(100) }),
})

export const submitPublicSchema = z.object({
  params: z.object({ token: z.string().min(20).max(100) }),
  body: z.object({
    answers: z.partialRecord(z.enum(MEASURE_IDS), answers),
  }),
})
