import { z } from 'zod'
import { PLAN_STATUS } from './treatment-plan.model.js'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const body = z.object({
  patientId: z.string().min(1),
  focus: z.string().trim().min(2).max(500),
  goals: z.array(z.string().trim().min(2).max(300)).min(1).max(12),
  interventions: z.string().trim().max(5000).optional(),
  frequency: z.string().trim().min(2).max(120),
  startDate: date,
  reviewDate: date,
  status: z.enum(Object.values(PLAN_STATUS)).optional(),
  notes: z.string().trim().max(5000).optional(),
})

export const createPlanSchema = z.object({ body })

export const updatePlanSchema = z.object({
  params: z.object({ planId: z.string().min(1) }),
  body: body.partial(),
})

export const planIdSchema = z.object({
  params: z.object({ planId: z.string().min(1) }),
})

export const listPlansSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    patientId: z.string().optional(),
    status: z.enum(Object.values(PLAN_STATUS)).optional(),
  }),
})
