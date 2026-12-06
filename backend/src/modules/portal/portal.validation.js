import { z } from 'zod'

const tokenParams = z.object({ token: z.string().min(10).max(120) })

export const tokenSchema = z.object({ params: tokenParams })

const text = (max) => z.string().trim().max(max)

export const detailsSchema = z.object({
  params: tokenParams,
  body: z.object({
    email: z.string().trim().toLowerCase().email().or(z.literal('')).optional(),
    address: text(200).optional(),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).optional(),
    emergencyContact: z
      .object({ name: text(100).optional(), relationship: text(60).optional(), phone: text(30).optional() })
      .optional(),
  }),
})
