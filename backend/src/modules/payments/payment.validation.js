import { z } from 'zod'
import { PAYMENT_METHODS, PATIENT_PAYMENT_SOURCES } from '../../constants/roles.js'

export const createPaymentSchema = z.object({
  body: z.object({
    invoiceId: z.string().min(1),
    amount: z.number().positive(),
    method: z.enum(PATIENT_PAYMENT_SOURCES),
    paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    notes: z.string().trim().max(500).optional(),
  }),
})

export const refundPaymentSchema = z.object({
  params: z.object({ paymentId: z.string().min(1) }),
  body: z.object({
    amount: z.number().positive(),
    paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: z.string().trim().min(2).max(500),
    method: z.enum(PATIENT_PAYMENT_SOURCES).optional(),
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

const patientParams = z.object({ patientId: z.string().min(1) })

export const balanceSchema = z.object({ params: patientParams })

export const balanceEntrySchema = z.object({
  params: patientParams,
  body: z.object({
    amount: z.number().positive(),
    method: z.enum(PAYMENT_METHODS),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    notes: z.string().trim().max(500).optional(),
  }),
})
