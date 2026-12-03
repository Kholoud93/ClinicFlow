import { z } from 'zod'
import { PAYMENT_METHODS } from '../../constants/roles.js'

export const createPaymentSchema = z.object({
  body: z.object({
    invoiceId: z.string().min(1),
    amount: z.number().positive(),
    method: z.enum(PAYMENT_METHODS),
    paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    notes: z.string().trim().max(500).optional(),
  }),
})

export const paymentIdSchema = z.object({
  params: z.object({ paymentId: z.string().min(1) }),
})

export const listPaymentsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    invoiceId: z.string().optional(),
  }),
})
