import { z } from 'zod'
import { PAYMENT_METHODS } from '../../constants/roles.js'
import { EXPENSE_CATEGORIES } from './expense.model.js'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const expenseBody = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().trim().min(2).max(200),
  amount: z.number().positive(),
  method: z.enum(PAYMENT_METHODS).optional(),
  paidOn: day,
  notes: z.string().trim().max(500).optional(),
})

export const createExpenseSchema = z.object({ body: expenseBody })

export const updateExpenseSchema = z.object({
  params: z.object({ expenseId: z.string().min(1) }),
  body: expenseBody.partial(),
})

export const expenseIdSchema = z.object({
  params: z.object({ expenseId: z.string().min(1) }),
})

export const periodSchema = z.object({
  query: z.object({ from: day, to: day }),
})

/** A period, optionally only online or only in-clinic sessions. */
export const earningsSchema = z.object({
  query: z.object({ from: day, to: day, mode: z.enum(['all', 'online', 'in-person']).optional() }),
})

export const earningSessionsSchema = z.object({
  query: z.object({ from: day, to: day, doctorId: z.string().regex(/^[a-f0-9]{24}$/).optional() }),
})

export const shareSchema = z.object({
  params: z.object({ doctorId: z.string().min(1) }),
  body: z.discriminatedUnion('type', [
    z.object({ type: z.literal('none') }),
    z.object({ type: z.literal('percent'), value: z.number().min(0).max(100) }),
    z.object({ type: z.literal('fixed'), value: z.number().min(0) }),
    z.object({ type: z.literal('clinic-fixed'), value: z.number().min(0) }),
  ]),
})

/** Pay for online sessions: 'same' uses the clinic share; valueUsd is the amount on dollar sessions. */
export const onlineShareSchema = z.object({
  params: z.object({ doctorId: z.string().min(1) }),
  body: z.object({
    type: z.enum(['same', 'percent', 'fixed', 'clinic-fixed']),
    value: z.number().min(0).optional(),
    valueUsd: z.number().min(0).optional(),
  }).refine((body) => body.type !== 'percent' || (body.value ?? 0) <= 100, { message: 'A percentage is at most 100' }),
})

export const yearSchema = z.object({
  query: z.object({ year: z.string().regex(/^\d{4}$/) }),
})

export const staffCutsSchema = z.object({
  body: z.object({
    cuts: z.array(z.object({ userId: z.string().min(1), amount: z.number().min(0).max(100000), onlineAmount: z.number().min(0).max(100000).optional(), ownerAmount: z.number().min(0).max(100000).nullable().optional() })).max(50),
  }),
})
