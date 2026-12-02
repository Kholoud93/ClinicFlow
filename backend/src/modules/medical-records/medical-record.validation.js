import { z } from 'zod'

export const createRecordSchema = z.object({
  body: z.object({
    patientId: z.string().min(1),
    doctorId: z.string().min(1),
    appointmentId: z.string().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: z.string().trim().max(500).optional(),
    diagnosis: z.string().trim().min(2).max(500),
    notes: z.string().trim().max(5000).optional(),
    treatment: z.string().trim().max(2000).optional(),
    bloodPressure: z.string().trim().max(20).optional(),
    heartRate: z.number().int().min(20).max(250).nullable().optional(),
    temperature: z.number().min(30).max(45).nullable().optional(),
  }),
})

export const updateRecordSchema = z.object({
  params: z.object({ recordId: z.string().min(1) }),
  body: createRecordSchema.shape.body.partial(),
})

export const recordIdSchema = z.object({
  params: z.object({ recordId: z.string().min(1) }),
})

export const listRecordsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    patientId: z.string().optional(),
    doctorId: z.string().optional(),
  }),
})
