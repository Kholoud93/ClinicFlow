import { z } from 'zod'

const text = (max) => z.string().trim().max(max)

const item = z.object({
  drugName: text(160).min(2),
  strength: text(60).optional(),
  form: text(60).optional(),
  dose: text(120).min(1),
  frequency: text(120).min(1),
  duration: text(120).min(1),
  instructions: text(500).optional(),
})

export const createPrescriptionSchema = z.object({
  body: z.object({
    patientId: z.string().min(1),
    recordId: z.string().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    items: z.array(item).min(1).max(20),
    diagnosis: text(300).optional(),
    notes: text(2000).optional(),
  }),
})

export const cancelPrescriptionSchema = z.object({
  params: z.object({ prescriptionId: z.string().min(1) }),
  body: z.object({
    reason: text(500).optional(),
  }).optional(),
})

export const prescriptionIdSchema = z.object({
  params: z.object({ prescriptionId: z.string().min(1) }),
})

export const listPrescriptionsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    patientId: z.string().optional(),
    status: z.enum(['active', 'cancelled']).optional(),
  }),
})
